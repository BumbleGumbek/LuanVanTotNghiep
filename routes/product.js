var express = require('express');
var router = express.Router();
const { logAdminAction } = require('../helpers/audit-helper');
const Category = require('../models/Category');
const Product = require("../models/Product");
const Supplier = require("../models/Supplier");
const Brand = require('../models/Brand');
const StockImport = require('../models/StockImport');
const { hasRole } = require('../middlewares/authorization');
const upload = require("../middlewares/upload");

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
        const sortOption = req.query.sort || 'newest';
        let sortObj = {};
        switch (sortOption) {
            case 'oldest':
                sortObj = { createdAt: 1 };
                break;
            case 'name_asc':
                sortObj = { name: 1 };
                break;
            case 'name_desc':
                sortObj = { name: -1 };
                break;
            case 'price_asc':
                sortObj = { salePrice: 1 };
                break;
            case 'price_desc':
                sortObj = { salePrice: -1 };
                break;
            case 'newest':
            default:
                sortObj = { createdAt: -1 };
                break;
        }

        const products = await Product.find(filter)
            .populate('category')
            .populate('supplier')
            .sort(sortObj);

        const categories = await Category.find({});
        res.render('admin/product/index', {
            plainProduct: products.map(p => p.toObject()),
            categories: categories.map(c => c.toObject()),
            selectedCategory: categoryId,
            keyword,
            sortOption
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

router.post('/create', hasRole('admin', 'store_manager'), upload.fields([{ name: 'image', maxCount: 1 }, { name: 'images', maxCount: 10 }]), async function(req, res, next) {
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

        const image = (req.files && req.files['image'] && req.files['image'].length > 0)
            ? req.files['image'][0].path
            : (req.body.imageUrl || "/uploads/default.jpg");

        let imagesArray = [];
        if (req.files && req.files['images'] && req.files['images'].length > 0) {
            imagesArray = req.files['images'].map(f => f.path);
        }
        if (imagesArray.length === 0) {
            imagesArray = [image];
        }

        const newProduct = new Product({

            name: req.body.name,

            shortDescription:
            req.body.shortDescription,

            description:
            req.body.description,

            image,

            images: imagesArray,

            category:
            req.body.category,

            supplier:
            req.body.supplier,

            brand:
            req.body.brand,

            salePrice:
                Number(req.body.salePrice) || 0,

            purchasePrice:
                Number(req.body.purchasePrice) || 0,

            material:
                (req.body.material || "").trim(),

            filters:
                req.body.filters
                    ? req.body.filters
                        .split(",")
                        .map(x => x.trim())
                        .filter(Boolean)
                    : [],

            featured:
                req.body.featured === "true",

            variants,

            status:
                req.body.status === "true"
        });

        await newProduct.save();
        await logAdminAction(req, 'Product', 'Thêm', newProduct._id, `Thêm sản phẩm ${newProduct.name}`);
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

router.post('/edit/:id', hasRole('admin', 'store_manager'), upload.fields([{ name: 'image', maxCount: 1 }, { name: 'images', maxCount: 10 }]), async function (req, res, next) {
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

        product.name = req.body.name.trim();
        product.brand=req.body.brand;
        product.material = req.body.material;
        if (req.files && req.files['image'] && req.files['image'].length > 0) {
            product.image = req.files['image'][0].path;
            if (!product.images || product.images.length === 0) {
                product.images = [product.image];
            }
        } else if (req.body.imageUrl && !product.image) {
            product.image = req.body.imageUrl;
            if (!product.images || product.images.length === 0) {
                product.images = [product.image];
            }
        }

        if (req.files && req.files['images'] && req.files['images'].length > 0) {
            const newImages = req.files['images'].map(f => f.path);
            product.images = (product.images || []).concat(newImages);
        }
        product.description = req.body.description;
        product.shortDescription =
            req.body.shortDescription;

        product.filters =
            req.body.filters
                ? req.body.filters
                    .split(",")
                    .map(x=>x.trim())
                    .filter(Boolean)
                : [];

        product.featured =
            req.body.featured === "true";
        product.category = req.body.category;
        product.supplier = req.body.supplier;
        product.salePrice = Number(req.body.salePrice);
        product.purchasePrice = Number(req.body.purchasePrice);
        product.status = req.body.status === 'true';
        product.brand = req.body.brand;
        product.featured =
            req.body.featured === "true";
        product.filters = req.body.filters || [];

        await product.save();
        await logAdminAction(req, 'Product', 'Sửa', product._id, `Sửa sản phẩm ${product.name}`);
        res.redirect('/admin/product');
    } catch (err) {
        next(err);
    }
});

router.delete('/:id', hasRole('admin', 'store_manager'), async function (req, res, next) {
    try {
        const deleted = await Product.findByIdAndDelete(req.params.id);
        if (deleted) await logAdminAction(req, 'Product', 'Xóa', deleted._id, `Xóa sản phẩm ${deleted.name}`);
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