// Import thư viện mongoose để làm việc với MongoDB
const mongoose = require("mongoose");
// Lấy đối tượng Schema từ mongoose
// Schema dùng để định nghĩa cấu trúc dữ liệu của collection
const Schema = mongoose.Schema;

/*
|--------------------------------------------------------------------------
| Schema lưu thông tin của MỘT sản phẩm cần báo giá
|--------------------------------------------------------------------------
| Một Request For Quotation (RFQ) có thể yêu cầu báo giá nhiều sản phẩm.
| Vì vậy mỗi sản phẩm sẽ được lưu bằng schema này.
*/
const RequestForQuotationItemSchema = new Schema({
        product: {
            type: Schema.Types.ObjectId,
            ref: "Product",
            default: null
        },

         // Tên sản phẩm tại thời điểm tạo RFQ.
         // Lưu riêng để nếu sau này Product đổi tên
         // thì RFQ vẫn giữ đúng thông tin ban đầu.

        draftProductName: {
            type: String,
            required: true,
            trim: true // Tự động bỏ khoảng trắng đầu và cuối
        },

        // Tên thương hiệu của sản phẩm.
        // Cũng lưu dạng "snapshot" để giữ lịch sử.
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
        shortDescription: {
            type: String,
            default: "" // Không bắt buộc nhập
        },
        description: {
            type: String,
            default: ""
        },
        size: {
            type: String,
            required: true
        },
        quantityRequested: {
            type: Number,
            required: true,
            min: 1
        }
    },
    {
    });


/*
|--------------------------------------------------------------------------
| Schema chính của Request For Quotation (RFQ)
|--------------------------------------------------------------------------
| Đại diện cho một yêu cầu báo giá gửi tới nhà cung cấp.
*/
const RequestForQuotationSchema = new Schema({
        requestCode: {
            type: String,
            required: true,
            unique: true
        },
        title: {
            type: String,
            required: true,
            trim: true
        },
        status: {
            type: String,
            enum: [
                "Draft",
                "Published",
                "Selected",
                "Closed"
            ],
            default: "Draft"
        },
        deadline: {
            type: Date,
            required: true
        },
        note: {
            type: String,
            default: ""
        },
        requestType: {
            type: String,
            enum: [
                "General",
                "Specific"
            ],
            default: "General"
        },

        // Danh sách các sản phẩm cần báo giá.
        // Một RFQ có thể chứa nhiều item.
        items: [RequestForQuotationItemSchema],
        createdBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true
        }
    },
    {
        timestamps: true
    });
module.exports = mongoose.model("RequestForQuotation", RequestForQuotationSchema);