const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const StockImportSchema = new Schema({

    importCode: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },

    product: {
        type: Schema.Types.ObjectId,
        ref: 'Product',
        required: true
    },

    supplier: {
        type: Schema.Types.ObjectId,
        ref: 'Supplier',
        required: true
    },

    purchaseOrder: {
        type: Schema.Types.ObjectId,
        ref: 'PurchaseOrder',
        required: true
    },

    size: {
        type: String,
        required: true,
        trim: true
    },

    quantity: {
        type: Number,
        required: true,
        min: 1
    },

    purchasePrice: {
        type: Number,
        required: true,
        min: 0
    },

    note: {
        type: String,
        trim: true
    },

    importedBy: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },

    importDate: {
        type: Date,
        default: Date.now
    }

}, {
    timestamps: true
});

module.exports = mongoose.model('StockImport', StockImportSchema);
