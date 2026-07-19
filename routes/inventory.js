var express = require('express');
var router = express.Router();
const upload = require('../middlewares/upload');
const Product = require('../models/Product');
const StockImport = require('../models/StockImport');
const Category = require('../models/Category');
const Brand = require('../models/Brand');
const Supplier = require('../models/Supplier');
const { hasRole } = require('../middlewares/authorization');

router.all('/*', function (req, res, next) {
    res.app.locals.layout = 'admin';
    next();
});

router.get('/overview', hasRole('admin', 'store_manager', 'warehouse'), async function(req, res, next) {
    try {
        const { filter = 'all', sort = '', keyword = '', perfFilter = 'all' } = req.query;

        let dbFilter = {};
        if (keyword) {
            dbFilter.name = {
                $regex: keyword,
                $options: 'i'
            };
        }

        const products = await Product.find(dbFilter).populate('category');
        let plainProducts = [];
        const today = new Date();

        for (const p of products) {
            const pObj = p.toObject();
            
            // Current Stock: Sum variants.quantity
            const currentStock = pObj.variants.reduce((sum, v) => sum + (v.quantity || 0), 0);
            
            // Imported: Sum StockImport.quantity for this product
            const importAgg = await StockImport.aggregate([
                { $match: { product: p._id } },
                { $group: { _id: null, totalImported: { $sum: '$quantity' } } }
            ]);
            const imported = importAgg.length > 0 ? importAgg[0].totalImported : 0;
            
            // Sold: product.sold
            const sold = pObj.sold || 0;
            
            // Last Import Date: Newest StockImport for this product
            const lastImport = await StockImport.findOne({ product: p._id })
                .sort({ importDate: -1 });
            
            let lastImportDateStr = 'N/A';
            let lastImportDateObj = null;
            let daysOnShelf = 'N/A';
            let daysOnShelfVal = -1; // numeric value for sorting
            
            if (lastImport) {
                lastImportDateObj = new Date(lastImport.importDate);
                lastImportDateStr = lastImportDateObj.toLocaleDateString('en-GB', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric'
                });
                
                // Days On Shelf: Today - Last Import Date
                const diffTime = Math.abs(today - lastImportDateObj);
                daysOnShelfVal = Math.floor(diffTime / (1000 * 60 * 60 * 24));
                daysOnShelf = daysOnShelfVal;
            }
            
            // Status: Out of Stock, Low Stock, In Stock
            let statusBadge = 'success';
            let statusText = 'In Stock';
            let statusKey = 'inStock';
            
            if (currentStock === 0) {
                statusBadge = 'danger';
                statusText = 'Out of Stock';
                statusKey = 'outOfStock';
            } else if (currentStock <= (pObj.lowStockThreshold || 5)) {
                statusBadge = 'warning';
                statusText = 'Low Stock';
                statusKey = 'lowStock';
            }
            
            // Performance Rule:
            // No Sales: sold === 0 && daysOnShelf >= 30
            // Slow Moving: daysOnShelf >= 30 && sold <= 5
            // Fast Moving: sold >= 10
            // Normal: default
            let perfText = 'Normal';
            let perfBadge = 'primary'; // blue badge
            let perfKey = 'normal';
            
            if (sold === 0 && daysOnShelfVal >= 30) {
                perfText = 'No Sales';
                perfBadge = 'danger'; // red
                perfKey = 'noSales';
            } else if (daysOnShelfVal >= 30 && sold <= 15) {
                perfText = 'Slow Moving';
                perfBadge = 'warning text-dark'; // yellow
                perfKey = 'slowMoving';
            } else if (sold >= 20) {
                perfText = 'Fast Moving';
                perfBadge = 'success'; // green
                perfKey = 'fastMoving';
            }
            
            plainProducts.push({
                ...pObj,
                currentStock,
                imported,
                sold,
                lastImportDate: lastImportDateStr,
                lastImportDateObj,
                daysOnShelf,
                daysOnShelfVal,
                statusText,
                statusBadge,
                statusKey,
                perfText,
                perfBadge,
                perfKey
            });
        }

        // Apply filters
        if (filter !== 'all') {
            plainProducts = plainProducts.filter(p => p.statusKey === filter);
        }
        if (perfFilter !== 'all') {
            plainProducts = plainProducts.filter(p => p.perfKey === perfFilter);
        }

        // Apply sorting
        if (sort === 'mostSold') {
            plainProducts.sort((a, b) => b.sold - a.sold);
        } else if (sort === 'leastSold') {
            plainProducts.sort((a, b) => a.sold - b.sold);
        } else if (sort === 'highestStock') {
            plainProducts.sort((a, b) => b.currentStock - a.currentStock);
        } else if (sort === 'lowestStock') {
            plainProducts.sort((a, b) => a.currentStock - b.currentStock);
        } else if (sort === 'oldestOnShelf') {
            plainProducts.sort((a, b) => b.daysOnShelfVal - a.daysOnShelfVal);
        } else if (sort === 'newestImport') {
            plainProducts.sort((a, b) => {
                const dateA = a.lastImportDateObj ? a.lastImportDateObj.getTime() : 0;
                const dateB = b.lastImportDateObj ? b.lastImportDateObj.getTime() : 0;
                return dateB - dateA;
            });
        }

        // Populate dropdown options state
        const filterOptions = [
            { value: 'all', text: 'Tất cả trạng thái', selected: filter === 'all' },
            { value: 'inStock', text: 'Còn hàng', selected: filter === 'inStock' },
            { value: 'lowStock', text: 'Sắp hết hàng', selected: filter === 'lowStock' },
            { value: 'outOfStock', text: 'Hết hàng', selected: filter === 'outOfStock' }
        ];

        const perfFilterOptions = [
            { value: 'all', text: 'Tất cả hiệu suất', selected: perfFilter === 'all' },
            { value: 'fastMoving', text: 'Bán chạy (Fast Moving)', selected: perfFilter === 'fastMoving' },
            { value: 'normal', text: 'Bình thường (Normal)', selected: perfFilter === 'normal' },
            { value: 'slowMoving', text: 'Bán chậm (Slow Moving)', selected: perfFilter === 'slowMoving' },
            { value: 'noSales', text: 'Không bán được (No Sales)', selected: perfFilter === 'noSales' }
        ];

        const sortOptions = [
            { value: '', text: 'Mặc định', selected: !sort },
            { value: 'mostSold', text: 'Bán nhiều nhất', selected: sort === 'mostSold' },
            { value: 'leastSold', text: 'Bán ít nhất', selected: sort === 'leastSold' },
            { value: 'highestStock', text: 'Tồn kho nhiều nhất', selected: sort === 'highestStock' },
            { value: 'lowestStock', text: 'Tồn kho ít nhất', selected: sort === 'lowestStock' },
            { value: 'oldestOnShelf', text: 'Nằm kho lâu nhất', selected: sort === 'oldestOnShelf' },
            { value: 'newestImport', text: 'Mới nhập gần đây', selected: sort === 'newestImport' }
        ];

        res.render('admin/inventory/overview', {
            title: 'Stock Overview',
            plainProducts,
            filterOptions,
            perfFilterOptions,
            sortOptions,
            selectedFilter: filter,
            selectedPerfFilter: perfFilter,
            selectedSort: sort,
            keyword,
            success_message: req.flash('success_message')
        });
    } catch (err) {
        next(err);
    }
});

router.get('/import', hasRole('admin', 'warehouse'), async function(req, res, next) {
    try {
        req.flash(
            "error_message",
            "Manual stock import has been disabled. Please import stock from Purchase Orders."
        );

        return res.redirect("/admin/purchase-order");
        const products = await Product.find({}).populate('category').populate('supplier');
        const categories = await Category.find({});
        const suppliers = await Supplier.find({ status: true });

        const plainProducts = products.map(p => p.toObject());
        const plainCategories = categories.map(c => c.toObject());
        const plainSuppliers = suppliers.map(s => s.toObject());

        res.render('admin/inventory/import', {
            title: 'Import Stock',
            plainProducts,
            plainCategories,
            plainSuppliers,
            productsJson: JSON.stringify(plainProducts)
        });
    } catch (err) {
        next(err);
    }
});

router.post('/import', hasRole('admin', 'warehouse'), upload.single('image'), async function(req, res, next) {
    try {
        req.flash(
            "error_message",
            "Manual stock import has been disabled. Please import stock from Purchase Orders."
        );

        return res.redirect("/admin/purchase-order");
        const {
            productSelect,
            productId,
            sizeSelect,
            sizeName,
            newSizeName,
            quantity,
            note
        } = req.body;

        const qtyVal = parseInt(quantity, 10);
        if (isNaN(qtyVal) || qtyVal < 1) {
            req.flash('error_message', 'Quantity must be at least 1.');
            return res.redirect('/admin/inventory/import');
        }

        let targetProduct = null;
        let finalSize = '';

        if (productSelect === 'new') {
            // Case C: Create a new product
            const { name, description, salePrice, category, supplier, imageUrl, status, lowStockThreshold } = req.body;
            
            finalSize = (newSizeName || '').trim();
            if (!finalSize) {
                req.flash('error_message', 'Please enter a size.');
                return res.redirect('/admin/inventory/import');
            }

            const imagePath = req.file ? req.file.path : (imageUrl || '/uploads/default.jpg');
            
            targetProduct = new Product({
                name,
                description,
                salePrice: parseFloat(salePrice) || 0,
                category,
                supplier,
                image: imagePath,
                variants: [{ size: finalSize, quantity: qtyVal }],
                status: status === 'true',
                lowStockThreshold: parseInt(lowStockThreshold, 10) || 5
            });
            await targetProduct.save();

        } else {
            // Product exists
            targetProduct = await Product.findById(productId);
            if (!targetProduct) {
                req.flash('error_message', 'Product not found.');
                return res.redirect('/admin/inventory/import');
            }

            if (sizeSelect === 'new') {
                // Case B: Product exists + Size is new
                finalSize = (newSizeName || '').trim();
                if (!finalSize) {
                    req.flash('error_message', 'Please enter a size.');
                    return res.redirect('/admin/inventory/import');
                }

                const variantExists = targetProduct.variants.find(v => v.size === finalSize);
                if (variantExists) {
                    variantExists.quantity += qtyVal;
                } else {
                    targetProduct.variants.push({ size: finalSize, quantity: qtyVal });
                }
                await targetProduct.save();
            } else {
                // Case A: Product exists + Size exists
                finalSize = sizeName;
                const variant = targetProduct.variants.find(v => v.size === finalSize);
                if (!variant) {
                    targetProduct.variants.push({ size: finalSize, quantity: qtyVal });
                } else {
                    variant.quantity += qtyVal;
                }
                await targetProduct.save();
            }
        }

        // Generate importCode automatically: NH-YYYYMMDD-XXXX
        const today = new Date();
        const dateStr = today.getFullYear().toString() +
                        (today.getMonth() + 1).toString().padStart(2, '0') +
                        today.getDate().toString().padStart(2, '0');
        const generatedCode =
            `PN-${dateStr}-${String(totalImports + 1).padStart(4,"0")}`;

        // Create StockImport document
        const stockImport = new StockImport({
            importCode: generatedCode,
            product: targetProduct._id,
            size: finalSize,
            quantity: qtyVal,
            note: (note || '').trim() || 'Nhập hàng từ kho',
            importedBy: req.user._id
        });
        await stockImport.save();

        req.flash('success_message', 'Stock imported successfully.');
        res.redirect('/admin/inventory/overview');

    } catch (err) {
        console.error("Import Stock Error:", err);
        req.flash('error_message', 'An error occurred during stock import: ' + err.message);
        res.redirect('/admin/inventory/import');
    }
});


router.get('/report', hasRole('admin', 'store_manager', 'warehouse'), async function(req, res, next) {
    try {
        const { startDate, endDate, category, brand, stockStatus } = req.query;

        // Fetch categories and brands for filter dropdowns
        const categories = await Category.find({ status: true }).sort({ name: 1 }).lean();
        const brands = await Brand.find({ status: true }).sort({ name: 1 }).lean();

        // Filter products
        let matchCondition = {};
        if (category) matchCondition.category = category;
        if (brand) matchCondition.brand = brand;
        
        if (startDate && endDate) {
            matchCondition.createdAt = {
                $gte: new Date(startDate + 'T00:00:00.000Z'),
                $lte: new Date(endDate + 'T23:59:59.999Z')
            };
        } else if (startDate) {
            matchCondition.createdAt = { $gte: new Date(startDate + 'T00:00:00.000Z') };
        } else if (endDate) {
            matchCondition.createdAt = { $lte: new Date(endDate + 'T23:59:59.999Z') };
        }

        const stockImports = await StockImport.find().sort({ importDate: -1 }).lean();
        const latestPriceMap = {};
        stockImports.forEach(imp => {
            const pId = imp.product.toString();
            if (!latestPriceMap[pId] && imp.purchasePrice) {
                latestPriceMap[pId] = imp.purchasePrice;
            }
        });

        const products = await Product.find(matchCondition).populate('category').populate('brand').lean();

        let reportData = [];
        let totalProducts = products.length;
        let totalStockQty = 0;
        let totalInventoryValue = 0;
        let lowStockProductsCount = 0;

        const categoryStatsMap = {};

        products.forEach(p => {
            const importPrice = p.purchasePrice || latestPriceMap[p._id.toString()] || 0;
            const retailPrice = p.salePrice || 0;
            
            p.variants.forEach(v => {
                let status = 'Còn hàng';
                let badge = 'success';
                
                if (v.quantity === 0) {
                    status = 'Hết hàng';
                    badge = 'danger';
                } else if (v.quantity <= (p.lowStockThreshold || 5)) {
                    status = 'Sắp hết';
                    badge = 'warning';
                }

                let keep = true;
                if (stockStatus === 'in_stock' && status !== 'Còn hàng') keep = false;
                if (stockStatus === 'low_stock' && status !== 'Sắp hết') keep = false;
                if (stockStatus === 'out_of_stock' && status !== 'Hết hàng') keep = false;

                if (keep) {
                    const rowQty = v.quantity || 0;
                    const inventoryValue = rowQty * importPrice;
                    
                    const catName = p.category ? p.category.name : 'Khác';

                    reportData.push({
                        sku: p.sku || 'N/A',
                        image: p.image || '/uploads/default.jpg',
                        name: p.name,
                        categoryName: catName,
                        brandName: p.brand ? p.brand.name : 'Khác',
                        size: v.size,
                        stockQty: rowQty,
                        importPrice: importPrice > 0 ? importPrice : 'N/A',
                        retailPrice: retailPrice,
                        inventoryValue: importPrice > 0 ? inventoryValue : 0,
                        status: status,
                        badge: badge
                    });

                    totalStockQty += rowQty;
                    totalInventoryValue += (importPrice > 0 ? inventoryValue : 0);
                    if (status === 'Sắp hết') lowStockProductsCount++;
                    
                    if (!categoryStatsMap[catName]) categoryStatsMap[catName] = 0;
                    categoryStatsMap[catName] += rowQty;
                }
            });
        });

        const catLabels = Object.keys(categoryStatsMap);
        const catData = Object.values(categoryStatsMap);
        
        const sortedData = [...reportData].sort((a, b) => b.stockQty - a.stockQty).slice(0, 10);
        const top10Labels = sortedData.map(item => item.name + ' (Size ' + item.size + ')');
        const top10Data = sortedData.map(item => item.stockQty);

        res.render('admin/inventory/report', {
            title: 'Báo cáo tồn kho',
            startDate,
            endDate,
            category,
            brand,
            stockStatus,
            categories,
            brands,
            reportData,
            totalProducts,
            totalStockQty,
            totalInventoryValue,
            lowStockProductsCount,
            catChartJSON: JSON.stringify({ labels: catLabels, data: catData }),
            top10ChartJSON: JSON.stringify({ labels: top10Labels, data: top10Data })
        });

    } catch (err) {
        next(err);
    }
});


router.get('/low-stock', hasRole('admin', 'store_manager', 'warehouse'), async function(req, res, next) {
    try {
        const products = await Product.find({}).populate('category');
        const lowStockProducts = [];

        for (const p of products) {
            const pObj = p.toObject();
            // Tính tổng tồn kho của toàn bộ các size
            const currentStock = pObj.variants.reduce((sum, v) => sum + (v.quantity || 0), 0);
            const threshold = pObj.lowStockThreshold !== undefined ? pObj.lowStockThreshold : 5;

            // Điều kiện cảnh báo: tổng tồn kho <= ngưỡng báo động
            if (currentStock <= threshold) {
                let statusBadge = 'warning';
                let statusText = 'Low Stock';
                if (currentStock === 0) {
                    statusBadge = 'danger';
                    statusText = 'Out of Stock';
                }

                lowStockProducts.push({
                    ...pObj,
                    currentStock,
                    threshold,
                    statusText,
                    statusBadge
                });
            }
        }

        res.render('admin/inventory/low-stock', {
            title: 'Low Stock Alert',
            lowStockProducts,
            success_message: req.flash('success_message'),
            error_message: req.flash('error_message')
        });
    } catch (err) {
        next(err);
    }
});

router.post('/update-threshold/:id', hasRole('admin'), async function(req, res, next) {
    try {
        const { threshold } = req.body;
        const thresholdVal = parseInt(threshold, 10);

        if (isNaN(thresholdVal) || thresholdVal < 0) {
            req.flash('error_message', 'Threshold must be a non-negative number.');
            return res.redirect('/admin/inventory/low-stock');
        }

        const updatedProduct = await Product.findByIdAndUpdate(
            req.params.id,
            { lowStockThreshold: thresholdVal },
            { new: true }
        );

        if (!updatedProduct) {
            req.flash('error_message', 'Product not found.');
            return res.redirect('/admin/inventory/low-stock');
        }

        req.flash('success_message', `Updated threshold for "${updatedProduct.name}" to ${thresholdVal}.`);
        res.redirect('/admin/inventory/low-stock');
    } catch (err) {
        next(err);
    }
});

module.exports = router;
