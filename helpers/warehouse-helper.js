/**
 * Create or update product and stock import logic
 */
const Product = require('../models/Product');
const StockImport = require('../models/StockImport');
const { generateSKU } = require('./product-helper');
const DEFAULT_MARKUP = 1.6;

async function processWarehouseImport(item, purchaseOrder, received, salePrice, userId) {
    if (!item.product) {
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
        const updated = await Product.updateOne(
            { _id: item.product, "variants.size": item.size },
            { $inc: { "variants.$.quantity": received } }
        );

        if (updated.matchedCount === 0) {
            await Product.updateOne(
                { _id: item.product },
                { $push: { variants: { size: item.size, quantity: received } } }
            );
        }

        const product = await Product.findById(item.product);
        if (product) {
            product.purchasePrice = item.purchasePrice;
            if (salePrice) {
                product.salePrice = salePrice;
            }
            if (item.images && item.images.length > 0) {
                if (!product.image || product.image === '/uploads/default.jpg') {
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
        const product = new Product({
            sku: await generateSKU(),
            name: item.productName,
            description: item.description || '',
            shortDescription: item.shortDescription || '',
            purchasePrice: item.purchasePrice,
            salePrice: salePrice || (item.purchasePrice * DEFAULT_MARKUP),
            image: item.images && item.images.length ? item.images[0] : '/uploads/default.jpg',
            images: item.images || [],
            category: item.category,
            brand: item.brand,
            supplier: purchaseOrder.supplier,
            material: item.material || '',
            filters: item.filters || [],
            lowStockThreshold: 5,
            variants: [{ size: item.size, quantity: received }]
        });
        await product.save();
        item.product = product._id;
    }

    const today = new Date();
    const dateStr = today.getFullYear().toString() + String(today.getMonth() + 1).padStart(2, '0') + String(today.getDate()).padStart(2, '0');
    const totalImports = await StockImport.countDocuments();
    const generatedCode = "SI-" + dateStr + "-" + String(totalImports + 1).padStart(3, '0');

    const stockImport = new StockImport({
        importCode: generatedCode,
        product: item.product,
        supplier: purchaseOrder.supplier,
        purchaseOrder: purchaseOrder._id,
        size: item.size,
        quantity: received,
        purchasePrice: item.purchasePrice,
        note: item.warehouseNote || '',
        importedBy: userId,
        importDate: new Date()
    });
    await stockImport.save();
    return item;
}

module.exports = { processWarehouseImport };
