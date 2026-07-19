const express = require("express");
const router = express.Router();
const { logAdminAction } = require('../helpers/audit-helper');

const RequestForQuotation = require("../models/RequestForQuotation");
const Quotation = require("../models/Quotation");
const PurchaseOrder = require("../models/PurchaseOrder");
const Product = require("../models/Product");
const Brand = require("../models/Brand");

const { hasRole } = require("../middlewares/authorization");

router.all("/*", function (req, res, next) {
    res.app.locals.layout = "admin";
    next();
});

router.get("/", hasRole("admin", "store_manager"), async function (req, res, next) {
        try {
            const { keyword = "" } = req.query;
            let filter = {};
            if (keyword) {
                filter.$or = [
                    { requestCode: { $regex: keyword, $options: "i" } },
                    { title: { $regex: keyword, $options: "i" } }
                ];
            }
            const rfqs = await RequestForQuotation
                .find(filter)
                .populate("createdBy", "firstName lastName")
                .sort({ createdAt: -1 })
                .lean();
            res.render("admin/request-for-quotation/index",
                {
                    title: "Request For Quotation",
                    rfqs,
                    keyword
                }
            );
        } catch (err) {
            next(err);
        }
    }
);

/* [GET] /admin/request-for-quotation/create */
router.get(
    "/create",
    hasRole("admin", "store_manager"),
    async function (req, res, next) {

        try {
            const productIdsParam = req.query.productIds || req.query.productId || "";
            const selectedIds = String(productIdsParam)
                .split(",")
                .map(id => id.trim())
                .filter(Boolean);

            const products = await Product
                .find({ status: true })
                .populate("brand")
                .populate("category")
                .sort({ name: 1 })
                .lean();
            const selectedProducts = selectedIds.length
                ? (await Product.find({ _id: { $in: selectedIds }, status: true })
                    .populate("brand")
                    .populate("category")
                    .sort({ name: 1 })
                    .lean()).map(product => {
                        let lowestQuantitySize = "";
                        if (product.variants && product.variants.length > 0) {
                            let lowest = product.variants[0];
                            for (let i = 1; i < product.variants.length; i++) {
                                if (product.variants[i].quantity < lowest.quantity) {
                                    lowest = product.variants[i];
                                }
                            }
                            lowestQuantitySize = lowest.size;
                        }

                        return {
                            ...product,
                            brandId: product.brand ? product.brand._id.toString() : "",
                            categoryId: product.category ? product.category._id.toString() : "",
                            lowestQuantitySize: lowestQuantitySize
                        };
                    })
                : [];

            const Category = require("../models/Category");
            const Brand = require("../models/Brand");

            const brands = await Brand
                .find()
                .sort({ name: 1 })
                .lean();
            const categories = await Category
                .find({ status: true })
                .sort({ name: 1 })
                .lean();

            res.render("admin/request-for-quotation/create", {
                title: "Create Request For Quotation",
                products,
                brands,
                categories,
                selectedProducts,
                isSpecificRFQ: selectedProducts.length > 0,
                isRfqCreatePage: true
            });

        } catch (err) {
            next(err);
        }

    }
);

/* [GET] /admin/request-for-quotation/:id */
router.get("/:id", hasRole("admin", "store_manager"), async function (req, res, next) {
        try {
            const rfq = await RequestForQuotation
                .findById(req.params.id)
                .populate("createdBy", "firstName lastName")
                .lean();
            if (!rfq) {
                req.flash(
                    "error_message",
                    "Request For Quotation not found."
                );
                return res.redirect(
                    "/admin/request-for-quotation"
                );
            }
            const quotationCount = await Quotation.countDocuments({
                requestForQuotation: rfq._id,
                status: { $ne: "Draft" }
            });
            res.render("admin/request-for-quotation/detail", {
                    title: rfq.requestCode,
                    rfq, quotationCount
                }
            );

        } catch (err) {
            next(err);
        }
    }
);

/* [GET] /admin/request-for-quotation/:id/quotations */
router.get(
    "/:id/quotations",
    hasRole("admin", "store_manager"),
    async function (req, res, next) {
        try {
            const rfq = await RequestForQuotation
                .findById(req.params.id)
                .lean();

            if (!rfq) {
                req.flash(
                    "error_message",
                    "Request For Quotation not found."
                );
                return res.redirect(
                    "/admin/request-for-quotation"
                );
            }

            const quotations = await Quotation
                .find({
                    requestForQuotation: rfq._id,
                    status: { $ne: "Draft" } // Chỉ hiển thị các báo giá đã phát hành (không nháp)
                })
                .populate("supplier", "name")
                .sort({
                    createdAt: 1
                })
                .lean();

            res.render(
                "admin/request-for-quotation/quotation-list",
                {
                    title: "Quotation List",
                    rfq,
                    quotations
                }
            );

        } catch (err) {
            next(err);
        }
    }
);

/* [GET] /admin/request-for-quotation/:id/comparison */
router.get(
    "/:id/comparison",
    hasRole("admin", "store_manager"),
    async function (req, res, next) {
        try {
            const rfq = await RequestForQuotation
                .findById(req.params.id)
                .lean();

            if (!rfq) {
                req.flash(
                    "error_message",
                    "Request For Quotation not found."
                );
                return res.redirect(
                    "/admin/request-for-quotation"
                );
            }

            const quotations = await Quotation
                .find({
                    requestForQuotation: rfq._id,
                    status: { $ne: "Draft" }
                })
                .populate("supplier")
                .populate("submittedBy", "firstName lastName")
                .populate("items.brand")
                .populate("items.category")
                .sort({
                    createdAt: 1
                })
                .lean();

            res.render(
                "admin/request-for-quotation/quotation",
                {
                    title: "Compare Quotations",
                    rfq,
                    quotations
                }
            );

        } catch (err) {
            next(err);
        }
    }
);

/* [GET] /admin/request-for-quotation/:id/quotation/:quotationId */
router.get(
    "/:id/quotation/:quotationId",
    hasRole("admin", "store_manager"),
    async function (req, res, next) {
        try {
            const rfq = await RequestForQuotation
                .findById(req.params.id)
                .lean();

            if (!rfq) {
                req.flash(
                    "error_message",
                    "Request For Quotation not found."
                );
                return res.redirect(
                    "/admin/request-for-quotation"
                );
            }

            const quotation = await Quotation
                .findById(req.params.quotationId)
                .populate("supplier")
                .populate("submittedBy", "firstName lastName")
                .populate("items.brand")
                .populate("items.category")
                .lean();

            if (!quotation) {
                req.flash(
                    "error_message",
                    "Quotation not found."
                );
                return res.redirect(
                    `/admin/request-for-quotation/${rfq._id}/quotations`
                );
            }

            res.render(
                "admin/request-for-quotation/quotation-detail",
                {
                    title: "Quotation Detail",
                    rfq,
                    quotation
                }
            );

        } catch (err) {
            next(err);
        }
    }
);

/* [POST] /admin/request-for-quotation/publish/:id */
router.post("/publish/:id", hasRole("admin", "store_manager"), async function (req, res, next) {
        try {
            const rfq = await RequestForQuotation.findById(req.params.id);
            if (!rfq) {
                req.flash(
                    "error_message",
                    "Request For Quotation not found."
                );
                return res.redirect(
                    "/admin/request-for-quotation"
                );
            }
            if (rfq.status !== "Draft") {
                req.flash(
                    "error_message",
                    "Only draft RFQ can be published."
                );
                return res.redirect(
                    `/admin/request-for-quotation/${rfq._id}`
                );
            }
            rfq.status = "Published";
            await rfq.save();
            req.flash(
                "success_message",
                "Request For Quotation published successfully."
            );
            res.redirect(
                `/admin/request-for-quotation/${rfq._id}`
            );
        } catch (err) {
            next(err);
        }
    }
);

/* [POST] /admin/request-for-quotation/create */
router.post("/create", hasRole("admin", "store_manager"), async function (req, res, next) {
        try {
            const {
                title,
                deadline,
                note,
                action,
                requestType
            } = req.body;
            
            if (!title || !title.trim()) {
                req.flash(
                    "error_message",
                    "Vui lòng nhập tiêu đề."
                );
                return res.redirect("back");
            }
            if (!deadline) {
                req.flash(
                    "error_message",
                    "Vui lòng nhập hạn báo giá."
                );
                return res.redirect("back");
            }

            //Sinh mã RFQ
            const count = await RequestForQuotation.countDocuments();
            const today = new Date();

            const dateString =
                today.getFullYear().toString() +
                String(today.getMonth() + 1).padStart(2, "0") +
                String(today.getDate()).padStart(2, "0");

            const rfqCode =
                `RFQ-${dateString}-${String(count + 1).padStart(3, "0")}`;
                
            let status = "Draft";
            if (action === "publish") {
                status = "Published";
            }
            
            let items = [];
            if (requestType === "Specific" && req.body.items) {
                items = req.body.items;
            }

            const newRFQ = await RequestForQuotation.create({
                requestCode: rfqCode,
                requestType,
                title,
                note,
                status,
                deadline,
                requestType: requestType || "General",
                createdBy: req.user._id,
                items: items
            });
            await logAdminAction(req, 'RFQ', 'Tạo', newRFQ._id, `Tạo RFQ ${newRFQ.requestCode}`);
            req.flash(
                "success_message",
                "Yêu cầu báo giá đã được tạo thành công."
            );
            res.redirect("/admin/request-for-quotation");
        } catch (err) {
            next(err);
        }
    }
);

/* [POST] Select quotation */
router.post("/:id/select/:quotationId", hasRole("admin", "store_manager"), async function (req, res, next) {
        try {
            const rfq = await RequestForQuotation.findById(req.params.id);
            if (!rfq) {
                req.flash(
                    "error_message",
                    "Request For Quotation not found."
                );
                return res.redirect(
                    "/admin/request-for-quotation"
                );
            }
            if (rfq.status !== "Published") {
                req.flash(
                    "error_message",
                    "Supplier has already been selected."
                );
                return res.redirect(
                    `/admin/request-for-quotation/${rfq._id}`
                );
            }
            const quotation = await Quotation
                .findById(req.params.quotationId);
            if (
                quotation.requestForQuotation.toString() !==
                req.params.id
            ) {

                req.flash(
                    "error_message",
                    "Quotation does not belong to this RFQ."
                );

                return res.redirect("back");
            }
            if (!quotation) {
                req.flash(
                    "error_message",
                    "Quotation not found."
                );
                return res.redirect(
                    "back"
                );
            }
            rfq.status = "Selected";
            await rfq.save();
            quotation.status = "Selected";
            await PurchaseOrder.findOne({
                quotation: quotation._id
            });
            await quotation.save();
            await Quotation.updateMany(
                {
                    requestForQuotation: rfq._id,
                    _id: {
                        $ne: quotation._id
                    }
                },
                {
                    $set: {
                        status: "Rejected"
                    }
                }
            );
            res.redirect(
                `/admin/purchase-order/create/${quotation._id}`
            );
        } catch (err) {
            next(err);
        }
    }
);

/* [GET] /admin/request-for-quotation/edit/:id */
router.get("/edit/:id", hasRole("admin", "store_manager"), async function (req, res, next) {
    try {
        const rfq = await RequestForQuotation.findById(req.params.id).lean();
        if (!rfq) {
            req.flash("error_message", "Không tìm thấy yêu cầu báo giá.");
            return res.redirect("/admin/request-for-quotation");
        }
        if (rfq.status !== "Draft") {
            req.flash("error_message", "Chỉ được phép chỉnh sửa yêu cầu báo giá ở dạng Nháp.");
            return res.redirect(`/admin/request-for-quotation/${rfq._id}`);
        }
        res.render("admin/request-for-quotation/edit", {
            title: "Chỉnh sửa yêu cầu báo giá",
            rfq
        });
    } catch (err) {
        next(err);
    }
});

/* [POST] /admin/request-for-quotation/edit/:id */
router.post("/edit/:id", hasRole("admin", "store_manager"), async function (req, res, next) {
    try {
        const { title, deadline, note, action } = req.body;
        const rfq = await RequestForQuotation.findById(req.params.id);
        if (!rfq) {
            req.flash("error_message", "Không tìm thấy yêu cầu báo giá.");
            return res.redirect("/admin/request-for-quotation");
        }
        if (rfq.status !== "Draft") {
            req.flash("error_message", "Chỉ được phép chỉnh sửa yêu cầu báo giá ở dạng Nháp.");
            return res.redirect(`/admin/request-for-quotation/${rfq._id}`);
        }
        if (!title || !title.trim()) {
            req.flash("error_message", "Vui lòng nhập tiêu đề.");
            return res.redirect("back");
        }
        if (!deadline) {
            req.flash("error_message", "Vui lòng nhập hạn báo giá.");
            return res.redirect("back");
        }
        rfq.title = title;
        rfq.deadline = deadline;
        rfq.note = note;
        if (action === "publish") {
            rfq.status = "Published";
        }
        if (rfq.requestType === "Specific" && req.body.items) {
            rfq.items = req.body.items;
        } else if (rfq.requestType === "General") {
            rfq.items = [];
        }
        await rfq.save();
        req.flash("success_message", "Cập nhật yêu cầu báo giá thành công.");
        res.redirect(`/admin/request-for-quotation/${rfq._id}`);
    } catch (err) {
        next(err);
    }
});

/* [POST] /admin/request-for-quotation/delete/:id */
router.post("/delete/:id", hasRole("admin", "store_manager"), async function (req, res, next) {
    try {
        const rfq = await RequestForQuotation.findById(req.params.id);
        if (!rfq) {
            req.flash("error_message", "Không tìm thấy yêu cầu báo giá.");
            return res.redirect("/admin/request-for-quotation");
        }
        if (rfq.status !== "Draft") {
            req.flash("error_message", "Chỉ được phép xóa yêu cầu báo giá ở dạng Nháp.");
            return res.redirect(`/admin/request-for-quotation/${rfq._id}`);
        }
        await RequestForQuotation.findByIdAndDelete(rfq._id);
        req.flash("success_message", "Xóa bản nháp yêu cầu báo giá thành công.");
        res.redirect("/admin/request-for-quotation");
    } catch (err) {
        next(err);
    }
});

module.exports = router;
