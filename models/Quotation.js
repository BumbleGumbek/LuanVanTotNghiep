const mongoose = require("mongoose");
const Schema = mongoose.Schema;
/*
|--------------------------------------------------------------------------
| Schema lưu thông tin báo giá của MỘT sản phẩm
|--------------------------------------------------------------------------
| Mỗi Quotation sẽ báo giá cho nhiều sản phẩm.
| Mỗi sản phẩm tương ứng một item.
*/
const QuotationItemSchema = new Schema({
    /*
     * ID của item trong Request For Quotation.
     * Dùng để biết báo giá này đang trả lời cho sản phẩm nào.
     */
    rfqItem:{
        type:Schema.Types.ObjectId,
        default:null
    },
    /*
     * Tên sản phẩm mà Supplier đề xuất.
     * Có thể giống hoặc khác tên trong RFQ.
     */
    proposedProductName: {
        type: String,
        required: true,
        trim: true
    },
    /*
     * Thương hiệu mà Supplier đề xuất
     */
    brand: {
        type: Schema.Types.ObjectId,
        ref: "Brand",
        required: true
    },
    category: {
        type: Schema.Types.ObjectId,
        ref: "Category",
        required: true
    },
    size: {
        type: String,
        required: true,
        trim: true
    },
    quantityRequested: {
        type: Number,
        required: true,
        min: 1,
        default: 1
    },
    shortDescription: {
        type: String,
        default: ""
    },
    description: {
        type: String,
        default: ""
    },
    material: {
        type: String,
        default: "",
        trim: true
    },

    filters: [
        {
            type: String,
            trim: true
        }
    ],
    note: {
        type: String,
        default: ""
    },
    /*
     * Hình ảnh sản phẩm Supplier gửi.
     */
    proposedImages: [
        {
            type: String
        }
    ],
    proposedPurchasePrice: {
        type: Number,
        required: true,
        min: 0
    },
    /*
     * Supplier có thể cung cấp sản phẩm này hay không.
     *
     * true  = Có hàng
     * false = Không có hàng
     */
    canSupply: {
        type: Boolean,
        default: true
    }

});
/*
|--------------------------------------------------------------------------
| Schema chính của Quotation
|--------------------------------------------------------------------------
| Một Quotation là một bảng báo giá
| do Supplier gửi cho Store.
*/
const QuotationSchema = new Schema({

        /*
         * Mã báo giá.
         *
         * Ví dụ:
         * QT0001
         */
        quotationCode: {
            type: String,
            required: true,
            unique: true
        },

        /*
         * RFQ mà báo giá này phản hồi.
         */
        requestForQuotation: {
            type: Schema.Types.ObjectId,
            ref: "RequestForQuotation",
            required: true
        },

        /*
         * Supplier gửi báo giá.
         */
        supplier: {
            type: Schema.Types.ObjectId,
            ref: "Supplier",
            required: true
        },

        /*
         * Người gửi báo giá.
         */
        submittedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        /*
         * Trạng thái báo giá.
         *
         * Submitted
         *      Đã gửi.
         *
         * Selected
         *      Được chọn.
         *
         * Rejected
         *      Không được chọn.
         *
         * Withdrawn
         *      Supplier rút báo giá.
         */
        status: {
            type: String,
            enum: [
                "Draft",
                "Submitted",
                "Selected",
                "Rejected",
                "Withdrawn"
            ],
            default: "Draft"
        },

        /*
         * Tổng giá trị báo giá.
         */
        totalAmount: {
            type: Number,
            default: 0,
            min: 0
        },
        notes:{

            type:String,

            default:""

        },

        /*
         * Danh sách các sản phẩm được báo giá.
         */
        items: [QuotationItemSchema]

    },
    {
        /*
         * Tự động tạo:
         * createdAt
         * updatedAt
         */
        timestamps: true
    });


/*
|--------------------------------------------------------------------------
| Index
|--------------------------------------------------------------------------
|
| Một Supplier chỉ được gửi MỘT báo giá
| cho MỘT Request For Quotation.
|
| Không thể tạo:
|
| RFQ001 + Supplier A
|
| hai lần.
|
*/
QuotationSchema.index(
    {
        requestForQuotation: 1,
        supplier: 1
    },
    {
        unique: true
    }
);

module.exports = mongoose.model("Quotation", QuotationSchema);