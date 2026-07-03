const multer = require('multer');
var express = require('express');
var router = express.Router();
const Category = require('../models/Category');
const Product = require("../models/Product");
const Supplier = require("../models/Supplier");
const Brand = require('../models/Brand');
const StockImport = require('../models/StockImport');
const { hasRole } = require('../middlewares/authorization');

const storage = multer.diskStorage({
    destination: function(req, file, cb) {
        cb(null, 'public/uploads');
    },
    filename: function(req, file, cb) {
        cb(null, Date.now() + '-' + file.originalname);
    }
});

const upload = multer({
    storage: storage,
    fileFilter: function(req, file, cb){
        const allowedTypes = [
            'image/jpeg',
            'image/png',
            'image/webp'
        ];
        if(
            allowedTypes.includes(
                file.mimetype
            )
        ){
            cb(null, true);
        }else{
            cb(
                new Error(
                    'Only JPG, PNG and WEBP files are allowed.'
                )
            );
        }
    },
    limits:{
        fileSize: 5 * 1024 * 1024
    }
});

router.all('/*', function (req, res, next) {
    res.app.locals.layout = 'admin';
    next();
});

router.get('/', hasRole('admin', 'store_manager', 'warehouse'), async function(req, res, next) {
    try {
        const categoryId = req.query.category;
        const keyword = req.query.keyword || '';
        let filter = {};
        if (categoryId) {
            filter.category = categoryId;
        }
        if (keyword) {
            filter.name = {
                $regex: keyword,
                $options: 'i'
            };
        }
        const products = await Product.find(filter)
            .populate('category')
            .populate('supplier');

        const categories = await Category.find({});
        res.render('admin/product/index', {
            plainProduct: products.map(p => p.toObject()),
            categories: categories.map(c => c.toObject()),
            selectedCategory: categoryId,
            keyword
        });

    } catch (err) {
        next(err);
    }
});

/* [GET] /admin/product/detail/:id - Xem chi tiết sản phẩm */
router.get('/detail/:id', async function (req, res, next) {
    try {
        const product = await Product.findById(req.params.id)
            .populate('category')
            .populate('brand')
            .populate('supplier')
            .lean();
        const stockImports = await StockImport.find({
            product: product._id
        })
            .populate('supplier')
            .populate('importedBy')
            .sort({
                importDate: -1
            })
            .limit(5);

        if (!product) {
            req.flash('error_message', 'Product not found.');
            return res.redirect('/admin/product');
        }

        res.render('admin/product/detail', {
            product: product,
            stockImports: stockImports.map(item => item.toObject())
        });
    } catch (err) {
        console.error('Lỗi xem chi tiết sản phẩm:', err);
        next(err);
    }
});

router.get('/create', hasRole('admin', 'store_manager'), async function(req, res, next) {
    try {
        const categories = await Category.find({});
        const suppliers = await Supplier.find({ status: true });
        const brands = await Brand.find({ status: true }).sort({ name: 1 });

        res.render('admin/product/create', {
            plainCategory: categories.map(c => c.toObject()),
            plainSupplier: suppliers.map(s => s.toObject()),
            plainBrand: brands.map(b => b.toObject())
        });
    } catch (err) {
        next(err);
    }
});

router.post('/create', hasRole('admin', 'store_manager'), upload.single('image'), async function(req, res, next) {
    try {
        let variants = [];

        if (req.body.sizes && req.body.quantities) {
            const sizes = Array.isArray(req.body.sizes) ? req.body.sizes : [req.body.sizes];
            const quantities = Array.isArray(req.body.quantities) ? req.body.quantities : [req.body.quantities];

            for (let i = 0; i < sizes.length; i++) {
                if (sizes[i].trim() !== '') {
                    variants.push({
                        size: sizes[i],
                        quantity: parseInt(quantities[i], 10) || 0
                    });
                }
            }
        }

        const lastProduct = await Product.findOne().sort({ sku: -1 });

        let nextNumber = 1;

        if (lastProduct && lastProduct.sku) {
            const match = lastProduct.sku.match(/\d+$/);
            if (match) {
                nextNumber = Number(match[0]) + 1;
            }
        }

        const sku = `LJ${String(nextNumber).padStart(6, '0')}`;

        const newProduct = new Product({
            name: req.body.name,
            description: req.body.description,
            image: req.file ? '/uploads/' + req.file.filename : (req.body.imageUrl || '/uploads/default.jpg'),
            category: req.body.category,
            supplier: req.body.supplier,
            brand: req.body.brand,
            price: req.body.price,
            purchasePrice: Number(req.body.purchasePrice) || 0,
            material: (req.body.material || '').trim(),
            variants: variants,
            status: req.body.status === 'true'
        });

        await newProduct.save();
        res.redirect('/admin/product');
    } catch (err) {
        console.error("Lỗi khi tạo sản phẩm mới:", err);
        next(err);
    }
});

router.get('/edit/:id', hasRole('admin', 'store_manager'), async function (req, res, next) {
    try {
        const product = await Product.findById(req.params.id)
            .populate('category')
            .populate('brand')
            .populate('supplier');
        const categories = await Category.find({});
        const suppliers = await Supplier.find({ status: true });
        const brands = await Brand.find({ status: true }).sort({ name: 1 });

        if (!product) return res.status(404).send('Product not found');

        res.render('admin/product/edit', {
            title: 'Edit Product',
            product: product.toObject(),
            plainCategory: categories.map(c => c.toObject()),
            plainBrand: brands.map(c => c.toObject()),
            plainSupplier: suppliers.map(s => s.toObject())
        });
    } catch (err) {
        next(err);
    }
});

router.post('/edit/:id', hasRole('admin', 'store_manager'), upload.single('image'), async function (req, res, next) {
    try {
        const product = await Product.findById(req.params.id);
        if (!product) return res.status(404).send('Product not found');

        // Xử lý cập nhật mảng variants từ form sửa
        let variants = [];
        if (req.body.sizes && req.body.quantities) {
            const sizes = Array.isArray(req.body.sizes) ? req.body.sizes : [req.body.sizes];
            const quantities = Array.isArray(req.body.quantities) ? req.body.quantities : [req.body.quantities];

            for (let i = 0; i < sizes.length; i++) {
                if (sizes[i]) {
                    variants.push({
                        size: sizes[i],
                        quantity: parseInt(quantities[i], 10)
                    });
                }
            }
            product.variants = variants;
        }

        product.name = req.body.name;
        product.description = req.body.description;
        if (req.file) {
            product.image = '/uploads/' + req.file.filename;
        }
        product.category = req.body.category;
        product.supplier = req.body.supplier;
        product.price = req.body.price;
        product.status = req.body.status === 'true';
        product.brand = req.body.brand;
        product.material = req.body.material;
        product.purchasePrice = req.body.purchasePrice;

        await product.save();
        res.redirect('/admin/product');
    } catch (err) {
        next(err);
    }
});

router.get('/delete/:id', hasRole('admin', 'store_manager'), async function (req, res, next) {
    try {
        await Product.findByIdAndDelete(req.params.id);
        res.redirect('/admin/product');
    } catch (err) {
        next(err);
    }
});

router.get('/inventory', hasRole('admin', 'store_manager', 'warehouse'), async function(req, res, next) {
    try {
        const products = await Product.find({}).populate('category');

        const plainProduct = products.map(p => {
            const pObj = p.toObject();
            pObj.totalInventory = pObj.variants.reduce((sum, v) => sum + (v.quantity || 0), 0);
            return pObj;
        });

        res.render('admin/product/inventory', {
            plainProduct: plainProduct
        });
    } catch (err) {
        next(err);
    }
});

module.exports = router;