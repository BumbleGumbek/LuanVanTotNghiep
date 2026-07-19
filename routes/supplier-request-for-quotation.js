const express = require("express");
const router = express.Router();

const RequestForQuotation = require("../models/RequestForQuotation");
const Quotation = require("../models/Quotation");
const Brand = require("../models/Brand");
const Category = require("../models/Category");
const PurchaseOrder = require("../models/PurchaseOrder");
const upload = require("../middlewares/upload");

const { hasRole } = require("../middlewares/authorization");

router.all("/*", function (req, res, next) {
    res.app.locals.layout = "admin";
    next();
});

/* [GET] /supplier/request-for-quotation */
router.get("/", hasRole("supplier"), async function (req, res, next) {
        try {
            const today = new Date();
            
            // Tìm tất cả báo giá của supplier này
            const supplierQuotations = await Quotation.find({
                supplier: req.user.supplierId
            }).lean();
            const quotedRfqIds = supplierQuotations.map(q => q.requestForQuotation.toString());

            // Tìm tất cả PO của supplier này để map trạng thái
            const purchaseOrders = await PurchaseOrder.find({
                supplier: req.user.supplierId
            }).lean();

            // Tìm RFQs: Hoặc đang Published (chưa hết hạn), hoặc đã được quoted bởi supplier này
            const rfqs = await RequestForQuotation.find({
                $or: [
                    {
                        status: "Published",
                        deadline: { $gte: today }
                    },
                    {
                        _id: { $in: quotedRfqIds }
                    }
                ]
            })
            .populate("createdBy", "firstName lastName")
            .sort({ createdAt: -1 })
            .lean();

            const rfqsWithQuotation = rfqs.map(rfq => {
                const quotation = supplierQuotations.find(q => q.requestForQuotation.toString() === rfq._id.toString());
                const po = quotation ? purchaseOrders.find(p => p.quotation.toString() === quotation._id.toString()) : null;
                return {
                    ...rfq,
                    hasQuoted: !!quotation,
                    quotationStatus: quotation ? quotation.status : null,
                    quotationId: quotation ? quotation._id : null,
                    poStatus: po ? po.status : null
                };
            });

            res.render("admin/supplier/request-for-quotation/index", {
                    title: "Request For Quotation",
                    rfqs: rfqsWithQuotation
                }
            );
        } catch (err) {
            next(err);
        }
    }
);

/* [GET] /supplier/request-for-quotation/:id */
router.get("/:id", hasRole("supplier"), async function (req, res, next) {
        try {
            const rfq = await RequestForQuotation
                    .findById(req.params.id)
                    .populate(
                        "createdBy",
                        "firstName lastName"
                    )
                    .lean();
            if (!rfq) {
                req.flash(
                    "error_message",
                    "Request For Quotation not found."
                );
                return res.redirect(
                    "/supplier/request-for-quotation"
                );
            }
            
            const quotation = await Quotation.findOne({
                requestForQuotation: rfq._id,
                supplier: req.user.supplierId
            }).lean();

            // Cho phép xem nếu RFQ đang Published, hoặc nếu Supplier đã gửi báo giá cho RFQ này
            if (rfq.status !== "Published" && !quotation) {
                req.flash(
                    "error_message",
                    "Yêu cầu báo giá này đã đóng."
                );
                return res.redirect(
                    "/supplier/request-for-quotation"
                );
            }
            const allowCreateProducts =
                rfq.items.length === 0;
            res.render(
                "admin/supplier/request-for-quotation/detail",
                {
                    title: rfq.requestCode,
                    rfq,
                    quotation,
                    allowCreateProducts
                }
            );
        } catch (err) {
            next(err);
        }
    }
);

/* [GET] /supplier/request-for-quotation/:id/quotation */
router.get("/:id/quotation", hasRole("supplier"), async function (req, res, next) {
        try {
            const rfq = await RequestForQuotation
                .findById(req.params.id)
                .lean();

            const allowCreateProducts = rfq ? rfq.requestType === "General" : false;

            if (!rfq) {
                req.flash(
                    "error_message",
                    "Request For Quotation not found."
                );
                return res.redirect(
                    "/supplier/request-for-quotation"
                );
            }
            const quotation = await Quotation.findOne({
                    requestForQuotation: rfq._id,
                    supplier: req.user.supplierId
                }).lean();

            if (rfq.status !== "Published" && !quotation) {
                req.flash(
                    "error_message",
                    "Request For Quotation is closed."
                );
                return res.redirect(
                    "/supplier/request-for-quotation"
                );
            }
            if (new Date(rfq.deadline) < new Date() && !quotation) {
                req.flash(
                    "error_message",
                    "Quotation deadline has expired."
                );
                return res.redirect(
                    "/supplier/request-for-quotation"
                );
            }
            
            const brands = await Brand.find().sort({ name: 1 }).lean();
            const categories = await Category.find().sort({ name: 1 }).lean();
            
            const brandsStr = brands.map(b => ({ ...b, _id: b._id.toString() }));
            const categoriesStr = categories.map(c => ({ ...c, _id: c._id.toString() }));
                
            if (quotation && quotation.items) {
                quotation.items = quotation.items.map(item => ({
                    ...item,
                    brand: item.brand ? item.brand.toString() : "",
                    category: item.category ? item.category.toString() : ""
                }));

                if (!allowCreateProducts && rfq && rfq.items) {
                    rfq.items = rfq.items.map(rfqItem => {
                        const qItem = quotation.items.find(
                            q => q.rfqItem && q.rfqItem.toString() === rfqItem._id.toString()
                        );
                        if (qItem) {
                            return {
                                ...rfqItem,
                                quantityRequested: qItem.quantityRequested,
                                proposedPurchasePrice: qItem.proposedPurchasePrice,
                                shortDescription: qItem.shortDescription,
                                description: qItem.description,
                                canSupply: qItem.canSupply,
                                proposedImages: qItem.proposedImages || [],
                                image: qItem.proposedImages && qItem.proposedImages.length > 0 ? qItem.proposedImages[0] : rfqItem.image,
                                note: qItem.note,
                                material: qItem.material,
                                filters: qItem.filters
                            };
                        }
                        return rfqItem;
                    });
                }
            }

            const today = new Date();
            const isExpired = new Date(rfq.deadline) < today;
            const isLocked = quotation && ["Selected", "Rejected"].includes(quotation.status);
            const isReadOnly = isExpired || isLocked;

            res.render(
                "admin/supplier/request-for-quotation/quotation",
                {
                    rfq,
                    quotation,
                    brands,
                    categories,
                    allowCreateProducts,
                    isReadOnly
                }
            );
        } catch (err) {
            next(err);
        }
    }
);

/* [POST] /supplier/request-for-quotation/:id/quotation */
    router.post("/:id/quotation", hasRole("supplier"), upload.any(), async function (req, res, next) {
    console.log(req.files);
    try {
        const rfq = await RequestForQuotation.findById(req.params.id);
        if (!rfq) {
            req.flash("error_message", "Request For Quotation not found.");
            return res.redirect("/supplier/request-for-quotation");
        }
        if (rfq.status !== "Published") {
            req.flash("error_message", "Request For Quotation is closed.");
            return res.redirect("/supplier/request-for-quotation");
        }
        if (new Date(rfq.deadline) < new Date()) {
            req.flash("error_message", "Quotation deadline has expired.");
            return res.redirect("/supplier/request-for-quotation");
        }

        let itemsInput = [];
        if (Array.isArray(req.body.items)) {
            itemsInput = req.body.items;
        } else {
            itemsInput = parseNestedItems(req.body);
        }

        let quotation = await Quotation.findOne({
            requestForQuotation: rfq._id,
            supplier: req.user.supplierId
        });

        const processedItems = [];

        const imageMap = {};
        (req.files || []).forEach(file => {
            imageMap[file.fieldname] = file.path;
        });

        for (const [index, item] of itemsInput.entries()) {
            if (
                !item.proposedProductName ||
                !item.brand ||
                !item.category ||
                !item.size
            ) {
                continue;
            }
            const purchasePrice = Number(item.proposedPurchasePrice);

            if (purchasePrice <= 0 || isNaN(purchasePrice)) {
                req.flash(
                    "error_message",
                    `Giá nhập của sản phẩm "${item.proposedProductName}" không hợp lệ.`
                );
                return res.redirect("back");
            }

            const oldItem = quotation?.items?.[index];

            processedItems.push({
                rfqItem: item.rfqItem || null,
                proposedProductName: item.proposedProductName.trim(),
                brand: item.brand,
                category: item.category,

                size: item.size.trim(),
                quantityRequested: Number(item.quantityRequested) || 1,
                proposedPurchasePrice: purchasePrice,
                proposedImages: imageMap[`items[${index}][image]`]
                    ? [imageMap[`items[${index}][image]`]]
                    : (oldItem?.proposedImages || []),

                shortDescription: item.shortDescription || "",
                description: item.description || "",
                material: item.material || "",
                filters: item.filters
                    ? item.filters.split(",").map(x => x.trim()).filter(Boolean)
                    : [],
                canSupply:
                    item.canSupply === "true" ||
                    item.canSupply === true,
                note: item.note || ""
            });

        }
        if (
            rfq.requestType === "Specific" &&
            processedItems.length !== rfq.items.length
        ) {
            req.flash(
                "error_message",
                "Thiếu sản phẩm cần báo giá."
            );

            return res.redirect("back");
        }
        const totalAmount =
            processedItems.reduce(
                (sum, item) =>
                    sum + Number(item.proposedPurchasePrice || 0),
                0
            );
        const notes = req.body.notes || "";
        const status = req.body.status === "Draft"
            ? "Draft"
            : "Submitted";

        if (quotation) {
            // Cập nhật báo giá cũ
            quotation.items = processedItems;
            quotation.totalAmount = totalAmount;
            quotation.notes = notes;
            quotation.status = status;
            await quotation.save();
        } else {
            // Tạo báo giá mới
            const count = await Quotation.countDocuments();
            const quotationCode = `QT-${String(count + 1).padStart(6, "0")}`;
            await Quotation.create({
                quotationCode,
                requestForQuotation: rfq._id,
                supplier: req.user.supplierId,
                submittedBy: req.user._id,
                items: processedItems,
                totalAmount,
                notes,
                status
            });
        }

        req.flash("success_message", "Lưu báo giá thành công.");
        res.redirect("/supplier/request-for-quotation");
    } catch (err) {
        next(err);
    }
});

module.exports = router;

