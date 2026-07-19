const mongoose = require("mongoose");
const Schema = mongoose.Schema;
/*
|--------------------------------------------------------------------------
| Schema lưu thông tin của MỘT sản phẩm trong Purchase Order
|--------------------------------------------------------------------------
| Mỗi Purchase Order có thể đặt mua nhiều sản phẩm,
| mỗi sản phẩm sẽ được lưu thành một item.
*/
const PurchaseOrderItemSchema = new Schema({
    /*
     * ID của item trong Quotation.
     * Dùng để biết sản phẩm này được tạo từ dòng báo giá nào.
     */
    quotationItem: {
        type: Schema.Types.ObjectId,
        required: true
    },
    product: {
        type: Schema.Types.ObjectId,
        ref: "Product",
        default: null
    },
    /*
     * Tên sản phẩm tại thời điểm tạo PO.
     *
     * Lưu snapshot để tránh thay đổi
     * khi Product bị sửa sau này.
     */
    productName: {
        type: String,
        required: true,
        trim: true
    },
    brand: {
        type: Schema.Types.ObjectId,
        ref: "Brand",
        required: true
    },
    shortDescription: {
        type: String,
        default: ""
    },

    description: {
        type: String,
        default: ""
    },

    images: [
        {
            type: String
        }
    ],
    purchasePrice: {
        type: Number,
        required: true,
        min: 0
    },
    size: {
        type: String,
        required: true
    },
    quantityOrdered: {
        type: Number,
        required: true,
        min: 1
    },
    quantityReceived: {
        type: Number,
        default: 0,
        min: 0
    },
    category: {
        type: Schema.Types.ObjectId,
        ref: "Category",
        default: null
    },

    material: {
        type: String,
        default: ""
    },

    filters: [
        {
            type: String
        }
    ],
    supplierNote: {
        type: String,
        default: ""
    },
    warehouseNote: {
        type: String,
        default: ""
    },
    status: {
        type: String,
        enum: [
            "Pending",
            "Received",
            "Shortage"
        ],
        default: "Pending"
    }

});
/*
|--------------------------------------------------------------------------
| Schema chính của Purchase Order
|--------------------------------------------------------------------------
| Purchase Order là đơn đặt hàng chính thức
| sau khi Store chọn một Quotation.
*/

const PurchaseOrderSchema = new Schema({

        // Mã Purchase Order.
        purchaseOrderCode: {
            type: String,
            required: true,
            unique: true
        },
        /*
         * RFQ gốc mà PO này được tạo từ.
         */
        requestForQuotation: {
            type: Schema.Types.ObjectId,
            ref: "RequestForQuotation",
            required: true
        },
        quotation: {
            type: Schema.Types.ObjectId,
            ref: "Quotation",
            required: true
        },
        supplier: {
            type: Schema.Types.ObjectId,
            ref: "Supplier",
            required: true
        },
        /*
         * Người tạo Purchase Order.
         */
        createdBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        status: {
            type: String,
            enum: [
                "PendingConfirmation",
                "Confirmed",
                "Delivered",
                "WaitingForPricing",
                "Imported",
                "Completed",
                "Cancelled"
            ],
            default: "PendingConfirmation"
        },

        /*
         * Đánh dấu đơn hàng có bị giao thiếu hay không.
         *
         * true  = Có thiếu hàng.
         * false = Đủ số lượng.
         */
        isShortage: {
            type: Boolean,
            default: false
        },
        importedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            default: null
        },
        importDate: {
            type: Date,
            default: null
        },
        warehouseNote: {
            type: String,
            default: ""
        },
        /*
         * Danh sách các sản phẩm trong đơn đặt hàng.
         */
        items: [PurchaseOrderItemSchema],
        history: [
            {
                action: {
                    type: String,
                    required: true
                },
                description: {
                    type: String,
                    default: ""
                },
                user: {
                    type: Schema.Types.ObjectId,
                    ref: "User"
                },
                role: {
                    type: String
                },
                createdAt: {
                    type: Date,
                    default: Date.now
                }
            }
        ]
    },
    {
        timestamps: true
    });

module.exports = mongoose.model("PurchaseOrder", PurchaseOrderSchema);