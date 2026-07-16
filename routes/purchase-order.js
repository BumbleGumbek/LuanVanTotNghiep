const express = require("express");
const router = express.Router();

const PurchaseOrder = require("../models/PurchaseOrder");
const Quotation = require("../models/Quotation");
const Product = require("../models/Product");
const StockImport = require("../models/StockImport");
const Brand = require("../models/Brand");
const RequestForQuotation = require("../models/RequestForQuotation");
const {generateSKU} = require("../helpers/product-helper");
const DEFAULT_MARKUP = 1.6;

const { hasRole } = require("../middlewares/authorization");

router.all("/*", function (req, res, next) {
    res.app.locals.layout = "admin";
    next();
});

router.get("/", hasRole("admin", "store_manager", "warehouse", "supplier"), async function (req, res, next) {
        try {
            const { keyword = "", status = "" } = req.query;
            let filter = {};
            if (req.user.role === "supplier") {
                filter = { supplier: req.user.supplierId };
            } else if (req.user.role === "warehouse") {
                filter.status = { $in: ["Confirmed", "Delivered", "Imported"] };
            }
            if (status) {
                if (req.user.role === "warehouse") {
                    if (["Confirmed", "Delivered", "Imported"].includes(status)) {
                        filter.status = status;
                    }
                } else {
                    filter.status = status;
                }
            }
            if (keyword) {
                filter.purchaseOrderCode = { $regex: keyword, $options: "i" };
            }
            const purchaseOrders = await PurchaseOrder
                    .find(filter)
                    .populate("supplier")
                    .populate("createdBy", "firstName lastName")
                    .sort({ createdAt: -1 })
                    .lean();
            const isWarehouse = req.user.role === "warehouse";
            res.render("admin/purchase-order/index", {
                    title: isWarehouse ? "Chờ nhập kho" : "Purchase Orders",
                    plainOrders: purchaseOrders,
                    baseUrl: req.baseUrl,
                    keyword,
                    selectedStatus: status,
                    isWarehouse
                }
            );
        } catch (err) {
            next(err);
        }
    }
);
/* [GET] /admin/purchase-order/create/:quotationId */
router.get(
    "/create/:quotationId",
    hasRole("admin", "store_manager"),
    async function (req, res, next) {

        try {

            const quotation = await Quotation
                .findById(req.params.quotationId)
                .populate("supplier")
                .lean();

            if (!quotation) {

                req.flash(
                    "error_message",
                    "Không tìm thấy báo giá."
                );

                return res.redirect(
                    "/admin/request-for-quotation"
                );

            }

            if (quotation.status !== "Selected") {

                req.flash(
                    "error_message",
                    "Báo giá này chưa được chọn."
                );

                return res.redirect("back");

            }

            const products = await Product
                .find({ status: true })
                .sort({ name: 1 })
                .lean();

            res.render(
                "admin/purchase-order/create",
                {
                    title: "Xác nhận tạo đơn đặt hàng",
                    quotation
                }
            );

        } catch (err) {

            next(err);

        }

    }
);
/* [POST] /admin/purchase-order/create/:quotationId */
router.post("/create/from-quotation/:quotationId", hasRole("admin", "store_manager"), async function (req, res, next) {
        try {
            const quotation = await Quotation
                .findById(req.params.quotationId)
                .populate("requestForQuotation");
            if (!quotation) {
                req.flash(
                    "error_message",
                    "Không tìm thấy báo giá."
                );
                return res.redirect(
                    "/admin/request-for-quotation"
                );
            }

            const existingPurchaseOrder =
                await PurchaseOrder.findOne({
                    quotation: quotation._id
                });
            if (existingPurchaseOrder) {
                req.flash(
                    "error_message",
                    "This quotation has already been converted into a Purchase Order."
                );
                return res.redirect(
                    `/admin/purchase-order/${existingPurchaseOrder._id}`
                );
            }
            if (quotation.status !== "Selected") {
                req.flash(
                    "error_message",
                    "Quotation has not been selected."
                );
                return res.redirect("back");
            }
            const totalPurchaseOrders = await PurchaseOrder.countDocuments();
            const today = new Date();
            const dateString =
                today.getFullYear().toString() +
                String(today.getMonth() + 1).padStart(2, "0") +
                String(today.getDate()).padStart(2, "0");
            const purchaseOrderCode =
                `PO-${dateString}-${String(totalPurchaseOrders + 1).padStart(3, "0")}`;
            const purchaseOrderItems = [];

            for (const quotationItem of quotation.items) {

                // Bỏ qua item không được tick checkbox
                if (!req.body.selected || !req.body.selected[quotationItem._id]) {
                    continue;
                }

                const quantity = Number(
                    req.body.quantity?.[quotationItem._id]
                );

                if (!Number.isInteger(quantity) || quantity <= 0) {
                    req.flash(
                        "error_message",
                        "Invalid quantity."
                    );

                    return res.redirect("back");
                }

                // Validate server: quantityOrdered không được vượt quantityRequested
                const maxQuantity = quotationItem.quantityRequested;
                if (quantity > maxQuantity) {
                    req.flash(
                        "error_message",
                        `Số lượng đặt của "${quotationItem.proposedProductName}" (${quantity}) vượt quá số lượng NCC có thể cung cấp (${maxQuantity}).`
                    );
                    return res.redirect("back");
                }

                const size = quotationItem.size;

                if (!size) {
                    req.flash(
                        "error_message",
                        "Size is required."
                    );
                    return res.redirect("back");
                }
                const rfqItem = quotation.requestForQuotation.items.find(
                    item => item._id.toString() === quotationItem.rfqItem?.toString()
                );

                const productId = rfqItem?.product || null;
                purchaseOrderItems.push({
                    quotationItem: quotationItem._id,
                    product: productId,
                    productName: quotationItem.proposedProductName,

                    brand: quotationItem.brand,
                    category: quotationItem.category,
                    material: quotationItem.material,

                    filters: quotationItem.filters,
                    shortDescription: quotationItem.shortDescription,
                    description: quotationItem.description,
                    images: quotationItem.proposedImages,
                    purchasePrice: quotationItem.proposedPurchasePrice,
                    size: quotationItem.size,

                    quantityOrdered: quantity,
                    quantityReceived: 0,
                    warehouseNote: ""
                });
            }
            const purchaseOrder = new PurchaseOrder({
                purchaseOrderCode,
                requestForQuotation: quotation.requestForQuotation._id,
                quotation: quotation._id,
                supplier: quotation.supplier,
                createdBy: req.user._id,
                status: "PendingConfirmation",
                items: purchaseOrderItems,

                history: [
                    {
                        action: "Tạo đơn đặt hàng",
                        user: req.user._id,
                        role: req.user.role
                    }
                ]
            });
            await purchaseOrder.save();

            req.flash(
                "success_message",
                "Đã tạo đơn đặt hàng thành công."
            );
            res.redirect(
                `/admin/purchase-order/${purchaseOrder._id}`
            );
        } catch (err) {
            next(err);
        }
    }
);

/* [GET] /admin/purchase-order/:id */
router.get("/:id", hasRole("admin", "store_manager", "warehouse", "supplier"), async function (req, res, next) {
        try {
            const purchaseOrder =
                await PurchaseOrder
                    .findById(req.params.id)
                    .populate("supplier")
                    .populate("quotation")
                    .populate("createdBy", "firstName lastName")
                    .populate("importedBy", "firstName lastName")
                    .populate("items.product")
                    .populate("items.brand")
                    .lean();
            if (!purchaseOrder) {
                req.flash(
                    "error_message",
                    "Không tìm thấy đơn đặt hàng."
                );
                return res.redirect(
                    req.baseUrl
                );
            }
            if (req.user.role === "supplier" && purchaseOrder.supplier._id.toString() !== req.user.supplierId.toString()) {
                return res.status(403).send("Access denied.");
            }
            purchaseOrder.totalAmount = purchaseOrder.items.reduce(
                (total, item) =>
                    total + item.purchasePrice * item.quantityOrdered,
                0
            );
            const canCheckGoods = req.user && ["admin", "warehouse"].includes(req.user.role) && ["Confirmed", "Delivered"].includes(purchaseOrder.status);
            const isWarehouse = req.user && req.user.role === "warehouse";
            const isSupplier = req.user && req.user.role === "supplier";
            if (isSupplier && purchaseOrder.history) {
                purchaseOrder.history = purchaseOrder.history.map(entry => {
                    entry.description = "";
                    return entry;
                });
            }
            const isStoreManager = req.user && req.user.role === "store_manager";
            const isAdmin = req.user && req.user.role === "admin";
            res.render(
                "admin/purchase-order/detail",
                {
                    title: purchaseOrder.purchaseOrderCode,
                    order: purchaseOrder,
                    backUrl: req.baseUrl,
                    canCheckGoods,
                    isWarehouse,
                    isSupplier,
                    isStoreManager,
                    isAdmin
                }
            );
        } catch (err) {
            next(err);
        }
    }
);

/* [POST] /admin/purchase-order/:id/accept */
router.post("/:id/accept", hasRole("supplier"), async function (req, res, next) {
        try {
            const purchaseOrder =
                await PurchaseOrder.findById(req.params.id);
            if (!purchaseOrder) {
                req.flash(
                    "error_message",
                    "Không tìm thấy đơn đặt hàng."
                );
                return res.redirect(
                    "/admin/purchase-order"
                );
            }
            if (
                purchaseOrder.supplier.toString()
                !==
                req.user.supplierId.toString()
            ) {
                return res.status(403).send("Access denied.");
            }
            if (
                purchaseOrder.status !==
                "PendingConfirmation"
            ) {
                req.flash(
                    "error_message",
                    "Purchase Order cannot be accepted."
                );
                return res.redirect(
                    `${req.baseUrl}/${purchaseOrder._id}`
                );
            }
            purchaseOrder.status = "Confirmed";
            purchaseOrder.history.push({
                action: "Nhà cung cấp xác nhận đơn hàng",
                user: req.user._id,
                role: req.user.role
            });
            await purchaseOrder.save();
            req.flash(
                "success_message",
                "Đã xác nhận đơn đặt hàng."
            );
            res.redirect(
                `${req.baseUrl}/${purchaseOrder._id}`
            );
        } catch (err) {
            next(err);
        }
    }
);

/* [POST] /admin/purchase-order/:id/deliver */
router.post("/:id/deliver", hasRole("supplier"), async function (req, res, next) {
    try {
        const purchaseOrder = await PurchaseOrder.findById(req.params.id);
        if (!purchaseOrder) {
            req.flash("error_message", "Không tìm thấy đơn đặt hàng.");
            return res.redirect(req.baseUrl);
        }
        if (purchaseOrder.supplier.toString() !== req.user.supplierId.toString()) {
            return res.status(403).send("Access denied.");
        }
        if (purchaseOrder.status !== "Confirmed") {
            req.flash("error_message", "Đơn hàng này chưa được xác nhận hoặc đã được giao.");
            return res.redirect(`${req.baseUrl}/${purchaseOrder._id}`);
        }
        purchaseOrder.status = "Delivered";
        purchaseOrder.history.push({
            action: "Nhà cung cấp đã giao hàng",
            user: req.user._id,
            role: req.user.role
        });
        await purchaseOrder.save();
        req.flash("success_message", "Đơn hàng đã được đánh dấu là Đã giao hàng.");
        res.redirect(`${req.baseUrl}/${purchaseOrder._id}`);
    } catch (err) {
        next(err);
    }
});

/* [POST] /admin/purchase-order/:id/reject */
router.post("/:id/reject", hasRole("supplier"), async function (req, res, next) {
    try {
        const purchaseOrder = await PurchaseOrder.findById(req.params.id);
        if (!purchaseOrder) {
            req.flash("error_message", "Không tìm thấy đơn đặt hàng.");
            return res.redirect(req.baseUrl);
        }
        if (purchaseOrder.supplier.toString() !== req.user.supplierId.toString()) {
            return res.status(403).send("Access denied.");
        }
        if (purchaseOrder.status !== "PendingConfirmation") {
            req.flash("error_message", "Đơn hàng này không thể từ chối.");
            return res.redirect(`${req.baseUrl}/${purchaseOrder._id}`);
        }
        purchaseOrder.status = "Cancelled";
        purchaseOrder.history.push({
            action: "Nhà cung cấp từ chối đơn đặt hàng",
            user: req.user._id,
            role: req.user.role
        });
        await purchaseOrder.save();
        req.flash("success_message", "Đã từ chối đơn đặt hàng thành công.");
        res.redirect(`${req.baseUrl}/${purchaseOrder._id}`);
    } catch (err) {
        next(err);
    }
});

/* [POST] /admin/purchase-order/:id/complete */
router.post("/:id/complete", hasRole("admin", "store_manager"), async function (req, res, next) {
    try {
        const purchaseOrder = await PurchaseOrder.findById(req.params.id);
        if (!purchaseOrder) {
            req.flash("error_message", "Không tìm thấy đơn đặt hàng.");
            return res.redirect(req.baseUrl);
        }
        if (purchaseOrder.status !== "Imported") {
            req.flash("error_message", "Đơn hàng này chưa được nhập kho hoặc đã hoàn thành.");
            return res.redirect(`${req.baseUrl}/${purchaseOrder._id}`);
        }
        purchaseOrder.status = "Completed";
        purchaseOrder.history.push({
            action: "Store Manager hoàn thành đơn hàng",
            user: req.user._id,
            role: req.user.role
        });
        await purchaseOrder.save();

        const rfq = await RequestForQuotation.findById(purchaseOrder.requestForQuotation);
        if (rfq && rfq.status === "Selected") {
            rfq.status = "Closed";
            await rfq.save();
        }

        req.flash("success_message", "Đơn đặt hàng đã được đánh dấu là Hoàn thành.");
        res.redirect(`${req.baseUrl}/${purchaseOrder._id}`);
    } catch (err) {
        next(err);
    }
});

/* [GET] /admin/purchase-order/:id/print */
router.get("/:id/print", hasRole("admin", "store_manager", "warehouse"), async function (req, res, next) {
    try {
        const purchaseOrder = await PurchaseOrder.findById(req.params.id)
            .populate("supplier")
            .populate("quotation")
            .populate("createdBy", "firstName lastName")
            .populate("importedBy", "firstName lastName")
            .populate("items.product")
            .populate("items.brand")
            .lean();
            
        if (!purchaseOrder) {
            req.flash("error_message", "Không tìm thấy đơn đặt hàng.");
            return res.redirect("/admin/purchase-order");
        }
        
        purchaseOrder.totalAmount = purchaseOrder.items.reduce(
            (total, item) => total + item.purchasePrice * item.quantityOrdered,
            0
        );

        const isWarehouse = req.user && req.user.role === "warehouse";

        res.render("admin/purchase-order/print", {
            layout: false,
            order: purchaseOrder,
            isWarehouse
        });
    } catch (err) {
        next(err);
    }
});

/* [GET] /admin/purchase-order/:id/check */
router.get("/:id/check", hasRole("admin", "warehouse"), async function (req, res, next) {
        try {
            const purchaseOrder =
                await PurchaseOrder
                    .findById(req.params.id)
                    .populate("supplier")
                    .populate("quotation")
                    .lean();
            if (!purchaseOrder) {
                req.flash(
                    "error_message",
                    "Không tìm thấy đơn đặt hàng."
                );
                return res.redirect(
                    "/admin/purchase-order"
                );
            }
            if (
                ![
                    "Confirmed",
                    "Delivered"
                ].includes(
                    purchaseOrder.status
                )
            ) {
                req.flash(
                    "error_message",
                    "Purchase Order is not ready for checking."
                );
                return res.redirect(
                    `/admin/purchase-order/${purchaseOrder._id}`
                );
            }
            res.render("admin/purchase-order/check",
                {
                    title: "Warehouse Check",
                    purchaseOrder
                }
            );
        } catch (err) {
            next(err);
        }
    }
);

/* [POST] /admin/purchase-order/:id/check */
router.post("/:id/check", hasRole("admin", "warehouse"), async function (req, res, next) {
    try {
        const purchaseOrder = await PurchaseOrder.findById(req.params.id);
        if (!purchaseOrder) {
            req.flash("error_message", "Không tìm thấy đơn đặt hàng.");
            return res.redirect("/admin/purchase-order");
        }
        if (!["Confirmed", "Delivered"].includes(purchaseOrder.status)) {
            req.flash("error_message", "Đơn hàng không ở trạng thái sẵn sàng để kiểm hàng/nhập kho.");
            return res.redirect(`/admin/purchase-order/${purchaseOrder._id}`);
        }

        let isShortage = false;
        const itemsInput = req.body.items || [];

        for (let i = 0; i < purchaseOrder.items.length; i++) {
            const item = purchaseOrder.items[i];
            const receivedInput = itemsInput[i] ? itemsInput[i].quantityReceived : null;
            const received = Number(receivedInput !== null && receivedInput !== undefined ? receivedInput : item.quantityOrdered);

            if (!Number.isInteger(received) || received < 0) {
                req.flash("error_message", "Số lượng thực nhận không hợp lệ.");
                return res.redirect("back");
            }
            if (received > item.quantityOrdered) {
                req.flash("error_message", `${item.productName}: Số lượng thực nhận không được lớn hơn số lượng đặt.`);
                return res.redirect("back");
            }

            item.quantityReceived = received;
            item.warehouseNote = (itemsInput[i] && itemsInput[i].warehouseNote) || "";

            if (received < item.quantityOrdered) {
                item.status = "Shortage";
                isShortage = true;
            } else {
                item.status = "Received";
            }

            // Tăng tồn kho variant của Product
            if (received > 0) {

                if (!item.product) {

                    // Với General RFQ, thử tìm Product đã tồn tại
                    const existingProduct = await Product.findOne({
                        name: item.productName,
                        brand: item.brand,
                        category: item.category,
                        material: item.material
                    });

                    if (existingProduct) {
                        item.product = existingProduct._id;
                    }

                }

                if (item.product) {

                    // Product đã tồn tại
                    const updated = await Product.updateOne(
                        {
                            _id: item.product,
                            "variants.size": item.size
                        },
                        {
                            $inc: {
                                "variants.$.quantity": received
                            }
                        }
                    );

                    if (updated.matchedCount === 0) {
                        await Product.updateOne(
                            {
                                _id: item.product
                            },
                            {
                                $push: {
                                    variants: {
                                        size: item.size,
                                        quantity: received
                                    }
                                }
                            }
                        );
                    }

                    const product = await Product.findById(item.product);

                    if (product) {

                        product.purchasePrice = item.purchasePrice;

                        if (item.images && item.images.length > 0) {

                            if (!product.image || product.image === "/uploads/default.jpg") {
                                product.image = item.images[0];
                            }

                            if (!product.images) {
                                product.images = [];
                            }

                            for (const img of item.images) {
                                if (!product.images.includes(img)) {
                                    product.images.push(img);
                                }
                            }
                        }

                        await product.save();
                    }

                } else {

                    // Product chưa tồn tại -> tạo mới
                    const product = new Product({
                        sku: await generateSKU(),
                        name: item.productName,
                        description: item.description || "",
                        shortDescription: item.shortDescription || "",
                        purchasePrice: item.purchasePrice,
                        salePrice: item.purchasePrice * DEFAULT_MARKUP,
                        image:
                            item.images && item.images.length
                                ? item.images[0]
                                : "/uploads/default.jpg",
                        images: item.images || [],
                        category: item.category,
                        brand: item.brand,
                        supplier: purchaseOrder.supplier,
                        material: item.material || "",
                        filters: item.filters || [],
                        lowStockThreshold: 5,
                        variants: [
                            {
                                size: item.size,
                                quantity: received
                            }
                        ]
                    });

                    await product.save();

                    item.product = product._id;
                }
                // Sinh mã nhập kho
                const today = new Date();
                const dateStr =
                    today.getFullYear().toString() +
                    String(today.getMonth() + 1).padStart(2, "0") +
                    String(today.getDate()).padStart(2, "0");

                const totalImports = await StockImport.countDocuments();
                const generatedCode =
                    `SI-${dateStr}-${String(totalImports + 1).padStart(3, "0")}`;

                // Tạo Stock Import
                const stockImport = new StockImport({
                    importCode: generatedCode,
                    product: item.product,
                    supplier: purchaseOrder.supplier,
                    purchaseOrder: purchaseOrder._id,
                    size: item.size,
                    quantity: received,
                    purchasePrice: item.purchasePrice,
                    note:
                        item.warehouseNote || "",
                    importedBy: req.user._id,
                    importDate: new Date()
                });
                await stockImport.save();
            }
        }

        purchaseOrder.isShortage = isShortage;
        purchaseOrder.warehouseNote = req.body.warehouseNote || "";
        purchaseOrder.status = "Imported";
        purchaseOrder.importedBy = req.user._id;
        purchaseOrder.importDate = new Date();

        // Đơn giản hóa lịch sử: chỉ ghi nhận Đã nhập kho
        purchaseOrder.history.push({
            action: "Đã nhập kho",
            description: isShortage
                ? "Kho đã nhập hàng nhưng còn thiếu số lượng."
                : "Kho đã nhập đầy đủ hàng.",
            user: req.user._id,
            role: req.user.role
        });

        await purchaseOrder.save();
        req.flash("success_message", "Xác nhận nhập kho thành công.");
        res.redirect(`/admin/purchase-order/${purchaseOrder._id}`);
    } catch (err) {
        next(err);
    }
});



module.exports = router;