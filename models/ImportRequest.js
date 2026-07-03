const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ImportRequestItemSchema = new Schema({
    product: {
        type: Schema.Types.ObjectId,
        ref: 'Product',
        required: true
    },

    size: {
        type: String,
        required: true
    },

    // Store Manager yêu cầu
    quantityRequested: {
        type: Number,
        required: true,
        min: 1
    },

    // Warehouse nhập thực tế
    quantityReceived: {
        type: Number,
        default: 0,
        min: 0
    },

    // Trạng thái của từng sản phẩm
    status: {
        type: String,
        enum: [
            'Pending',
            'Accepted',
            'Rejected',
            'PartiallyDelivered',
            'Completed'
        ],
        default: 'Pending'
    },

    // Supplier ghi chú
    supplierNote: {
        type: String,
        default: ''
    },

    // Warehouse ghi chú
    warehouseNote: {
        type: String,
        default: ''
    }

}, { _id: false });

const ImportRequestSchema = new Schema({
    requestCode: {
        type: String,
        required: true,
        unique: true
    },
    supplier: {
        type: Schema.Types.ObjectId,
        ref: 'Supplier',
        required: true
    },
    items: [ImportRequestItemSchema],
    status: {
        type: String,
        enum: ['Pending', 'Delivered', 'Completed', 'Rejected'],
        default: 'Pending',
        required: true
    },
    createdBy: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    rejectReason: {
        type: String,
        default: ''
    },
    note: {
        type: String,
        default: ''
    }
}, { timestamps: true });

module.exports = mongoose.model('ImportRequest', ImportRequestSchema);
