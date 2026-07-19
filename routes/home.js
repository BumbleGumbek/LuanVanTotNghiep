var express = require('express');
var router = express.Router();
const Product = require("../models/Product");
const Category = require("../models/Category");
const Brand = require("../models/Brand");
const Wishlist = require('../models/Wishlist');
const Order = require('../models/Order');
const Cart = require('../models/Cart');
const User = require('../models/User');
const Review = require('../models/Review');
const Coupon = require('../models/Coupon');
const bcryptjs = require('bcryptjs');
const payos = require('../config/payos');
const QRCode = require('qrcode');
const { sendOrderPaidEmail } = require('../helpers/mail-helper');


router.use(async (req, res, next) => {
  if (req.path.startsWith('/admin') || req.path.startsWith('/supplier') || req.path.startsWith('/login') || req.path.startsWith('/logout')) {
      return next();
  }
  
  if (req.isAuthenticated() && req.user.role !== 'customer') {
      if (req.user.role === 'supplier') {
          return res.redirect('/supplier/request-for-quotation');
      } else if (req.user.role === 'warehouse') {
          return res.redirect('/admin/inventory/overview');
      } else {
          return res.redirect('/admin');
      }
  }
  res.app.locals.layout = 'home';
  try {
    const cats = await Category.find({ status: true });
    res.locals.categories = cats.map(c => c.toObject());
    
    const brs = await Brand.find({ status: true });
    res.locals.brands = brs.map(b => b.toObject());
    
    const rawMaterials = await Product.distinct("material");
    res.locals.materials = rawMaterials.filter(m => m);
  } catch(e) {
    console.error('Error fetching global sidebar data:', e);
  }
  next();
});

router.get('/', async function(req, res, next) {
  try {
    const products = await Product.find({ 'variants.quantity': { $gt: 0 } }).sort({ createdAt: -1 }).limit(9);

    let wishlistProductIds = [];
    if (req.user) {
      const wishlist = await Wishlist.find({ user: req.user._id });
      wishlistProductIds = wishlist.map(w => w.product.toString());
    }

    const plainProduct = products.map(p => {
      const productObj = p.toObject();
      productObj.inWishlist = wishlistProductIds.includes(productObj._id.toString());
      return productObj;
    });

    const reviews = await Review.find({ status: { $ne: false } })
      .populate('user', 'firstName lastName avatar')
      .populate('product', 'name')
      .sort({ createdAt: -1 })
      .limit(6);

    res.render('home/index', {
      plainProduct: plainProduct,
      reviews: reviews.map(r => r.toObject()),
      activePage: 'home',
      isHome: true
    });
  } catch (err) {
    next(err);
  }
});

router.get('/logout', (req, res) => {
  req.logOut((err) => {
    if (err) {
      return res.status(500).send(err);
    }
    res.redirect('/');
  });
});

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

router.get('/api/products/autocomplete', async function(req, res, next) {
  try {
    const keyword = String(req.query.keyword || '').trim();

    if (keyword.length < 1) {
      return res.json({ products: [] });
    }

    const products = await Product.find({
      name: { $regex: escapeRegex(keyword), $options: 'i' },
      status: true,
      'variants.quantity': { $gt: 0 }
    })
      .select('name image')
      .sort({ sold: -1, createdAt: -1 })
      .limit(8)
      .lean();

    res.json({
      products: products.map(product => ({
        _id: product._id,
        name: product.name,
        image: product.image,
        url: `/product-detail/${product._id}`
      }))
    });
  } catch (err) {
    next(err);
  }
});


router.get('/product-detail/:id', async function (req, res, next) {
  try {
    const product = await Product.findOne({_id: req.params.id}).populate('category').populate('brand');
    if (!product) return res.status(404).send('Product not found');

    let relatedProductsRaw = [];

    if (product.category && product.category._id) {
      relatedProductsRaw = await Product.find({
        _id: { $ne: product._id },
        category: product.category._id,
        status: true,
        "variants.quantity": { $gt: 0 }
      })
          .sort({ sold: -1 })
          .limit(4);
    }


    let wishlistProductIds = [];
    if (req.user) {
      const wishlist = await Wishlist.find({ user: req.user._id });
      wishlistProductIds = wishlist.map(w => w.product.toString());
    }

    const productObj = product.toObject();
    productObj.inWishlist = wishlistProductIds.includes(productObj._id.toString());

    const allReviewsForStats = await Review.find({ product: product._id, status: { $ne: false } }).select('rating').lean();
    let totalRating = 0;
    allReviewsForStats.forEach(r => { totalRating += r.rating; });
    const totalReviewCount = allReviewsForStats.length;
    const avgRating = totalReviewCount > 0 ? (totalRating / totalReviewCount).toFixed(1) : 0;

    const page = parseInt(req.query.page) || 1;
    const limit = 5;
    const skip = (page - 1) * limit;

    const productReviews = await Review.find({ product: product._id, status: { $ne: false } })
        .populate('user', 'firstName lastName avatar')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean();

    const totalPages = Math.ceil(totalReviewCount / limit);
    let pages = [];
    for (let i = 1; i <= totalPages; i++) {
        pages.push({
            page: i,
            isCurrent: i === page
        });
    }


    // Kiểm tra variants trước khi reduce để tránh lỗi nếu variants rỗng
    productObj.totalQuantity = productObj.variants ? productObj.variants.reduce((sum, item) => sum + item.quantity, 0) : 0;

    const relatedProducts = relatedProductsRaw.map(p => {
      const pObj = p.toObject();
      pObj.inWishlist = wishlistProductIds.includes(pObj._id.toString());
      return pObj;
    });

    res.render('home/product-detail', {
      title: 'Detail',
      product: productObj,
      relatedProducts: relatedProducts,
      reviews: productReviews,
      avgRating: avgRating,
      reviewCount: totalReviewCount,
      currentPage: page,
      totalPages: totalPages,
      pages: pages,
      activePage: 'jewelry'
    });
  } catch (err) {
    next(err);
  }
});


router.get('/about', async function(req, res, next) {
  try {
    const reviews = await Review.find({ status: { $ne: false } })
      .populate('user', 'firstName lastName avatar')
      .populate('product', 'name')
      .sort({ createdAt: -1 })
      .limit(6);
    res.render('home/about', { 
      title: 'About', 
      activePage: 'about',
      reviews: reviews.map(r => r.toObject())
    });
  } catch (err) {
    next(err);
  }
});

router.get('/reviews', async function(req, res, next) {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = 10;
    const skip = (page - 1) * limit;

    const query = { status: { $ne: false } };
    const totalReviews = await Review.countDocuments(query);
    const totalPages = Math.ceil(totalReviews / limit);

    const reviews = await Review.find(query)
      .populate('user', 'firstName lastName avatar')
      .populate('product', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    const pages = [];
    for(let i=1; i<=totalPages; i++) {
        pages.push({ number: i, isCurrent: i === page });
    }

    res.render('home/reviews', { 
      title: 'Tất cả đánh giá', 
      activePage: 'home',
      reviews: reviews,
      pages: pages,
      hasPagination: totalPages > 1,
      hasPrevPage: page > 1,
      hasNextPage: page < totalPages,
      prevPage: page - 1,
      nextPage: page + 1
    });
  } catch (err) {
    next(err);
  }
});

router.get('/contact', function(req, res, next) {
  res.render('home/contact', { title: 'Contact', activePage: 'contact' });
});

router.get('/my-orders', async (req, res, next) => {
  if (!req.isAuthenticated()) {
    req.session.oldUrl = req.originalUrl;
    req.flash('error_message', 'Please login to view your orders');
    return res.redirect('/login');
  }
  try {
    const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 });
    res.render('home/my-orders', {
      title: 'My Orders',
      orders: orders.map(order => order.toObject()),
      activePage: 'orders'
    });
  } catch (err) {
    next(err);
  }
});

router.get('/my-orders/:id', async function(req, res, next) {
  try {
    console.log('APP_URL:', process.env.APP_URL);
    if (!req.isAuthenticated()) {
      req.session.oldUrl = req.originalUrl;
      return res.redirect('/login');
    }

    const order = await Order.findOne({
      _id: req.params.id,
      user: req.user._id
    }).populate('couponUsed');

    if (!order) {
      req.flash('error_message', 'Cannot find your order.');
      return res.redirect('/my-orders');
    }

    const reviews = await Review.find({ order: order._id, user: req.user._id });
    const isFullyReviewed = reviews.length === order.items.length;

    const plainOrder = order.toObject();
    plainOrder.isFullyReviewed = isFullyReviewed;

    let subtotal = 0;
    plainOrder.items = plainOrder.items.map(item => {
      const itemTotal = item.price_at_purchase * item.quantity;
      subtotal += itemTotal;
      return {
        ...item,
        subtotal: itemTotal
      };
    });
    plainOrder.subtotal = subtotal;
    plainOrder.discountAmount = Math.max(0, subtotal - plainOrder.totalPrice);

    plainOrder.isPaidStep = ['Paid', 'Shipping', 'Completed'].includes(order.status);
    plainOrder.isShippingStep = ['Shipping', 'Completed'].includes(order.status);
    plainOrder.isCompletedStep = order.status === 'Completed';

    let qrCodeImage = null;
    if (order.status === 'Shipping') {
      const appUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
      const qrUrl = `${appUrl}/order-track/${order._id}`;
      qrCodeImage = await QRCode.toDataURL(qrUrl);
      console.log('QR URL:', qrUrl);
      console.log('QR GENERATED:', qrCodeImage ? 'YES' : 'NO');
    }

    res.render('home/my-orders-detail', {
      order: plainOrder,
      qrCodeImage,
      activePage: 'orders'
    });

  } catch (err) {
    next(err);
  }
});

router.get('/order-track/:id', async function (req, res, next) {
  try {

    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.redirect('/');
    }

    const plainOrder = order.toObject();

    plainOrder.isPaidStep =
        ['Paid', 'Shipping', 'Completed']
            .includes(order.status);

    plainOrder.isShippingStep =
        ['Shipping', 'Completed']
            .includes(order.status);

    plainOrder.isCompletedStep =
        order.status === 'Completed';

    plainOrder.items = plainOrder.items.map(item => ({
      ...item,
      subtotal: item.salePrice_at_purchase * item.quantity
    }));

    res.render('home/order-track', {
      layout: false,
      order: plainOrder,
      title: 'Order Tracking'
    });

  } catch (err) {
    next(err);
  }
});

router.post('/cancel-order/:id', async function(req, res, next) {
  try {
    if (!req.isAuthenticated()) return res.redirect('/login');
    const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
    if (!order || order.status !== 'PendingPayment') {
      req.flash('error_message', 'Order not found or cannot be cancelled.');
      return res.redirect('/my-orders');
    }
    order.status = 'Cancelled';
    order.paymentStatus = 'Failed';
    await order.save();


    req.flash('success_message', 'Order has been cancelled successfully.');
    res.redirect('/my-orders/' + order._id);
  } catch (err) {
    next(err);
  }
});


router.get('/jewelry', async function(req, res, next) {
  try {
    const categoryFilter = req.query.cat;
    const brandFilter = req.query.brand;
    const materialFilter = req.query.material;
    const priceFilter = req.query.salePrice;
    const keyword = req.query.keyword;
    const colParam = req.query.col;
    
    let filter = { 'variants.quantity': { $gt: 0 }, status: true };

    if (keyword) {
      filter.$or = [
        { name: { $regex: keyword, $options: 'i' } },
        { description: { $regex: keyword, $options: 'i' } }
      ];
    }

    if (categoryFilter) {
      const category = await Category.findOne({ name: new RegExp('^' + categoryFilter + '$', "i") });
      if (category) filter.category = category._id;
    }

    if (brandFilter) {
      const brandsQuery = Array.isArray(brandFilter) ? brandFilter : [brandFilter];
      filter.brand = { $in: brandsQuery };
    }

    if (materialFilter) {
      const materialsQuery = Array.isArray(materialFilter) ? materialFilter : [materialFilter];
      filter.material = { $in: materialsQuery };
    }

    if (priceFilter) {
      const [minStr, maxStr] = priceFilter.split('-');
      if (minStr && maxStr) {
        filter.salePrice = { $gte: Number(minStr), $lte: Number(maxStr) };
      }
    }

    let query = Product.find(filter).populate('category');

    if (colParam === 'new') query = query.sort({ createdAt: -1 });
    else if (colParam === 'bestseller') query = query.sort({ sold: -1 });
    else if (colParam === 'price_asc') query = query.sort({ salePrice: 1 });
    else if (colParam === 'price_desc') query = query.sort({ salePrice: -1 });

    const page = parseInt(req.query.page) || 1;
    const limit = 12;
    const skip = (page - 1) * limit;

    const totalProducts = await Product.countDocuments(filter);
    const products = await query.skip(skip).limit(limit).exec();
    
    const totalPages = Math.ceil(totalProducts / limit);
    let pages = [];
    for (let i = 1; i <= totalPages; i++) {
        pages.push({
            page: i,
            isCurrent: i === page
        });
    }

    const queryObj = {...req.query};
    delete queryObj.page;
    const queryString = new URLSearchParams(queryObj).toString();
    const queryPrefix = queryString ? `&${queryString}` : '';
    
    const queryObjNoCol = {...queryObj};
    delete queryObjNoCol.col;
    const queryStringNoCol = new URLSearchParams(queryObjNoCol).toString();
    const queryPrefixNoCol = queryStringNoCol ? `&${queryStringNoCol}` : '';

    let wishlistProductIds = [];
    if (req.user) {
      const wishlist = await Wishlist.find({ user: req.user._id });
      wishlistProductIds = wishlist.map(w => w.product.toString());
    }

    const allCategories = await Category.find({ status: true });
    const allBrands = await Brand.find({ status: true });
    const rawMaterials = await Product.distinct("material");
    const allMaterials = rawMaterials.filter(m => m);

    res.render('home/index', {
      plainProduct: products.map(p => {
        const pObj = p.toObject();
        pObj.inWishlist = wishlistProductIds.includes(pObj._id.toString());
        return pObj;
      }),
      categories: allCategories.map(c => c.toObject()),
      brands: allBrands.map(b => b.toObject()),
      materials: allMaterials,
      activePage: 'jewelry',
      categoryFilter: categoryFilter,
      brandFilter: brandFilter ? (Array.isArray(brandFilter) ? brandFilter : [brandFilter]) : [],
      materialFilter: materialFilter ? (Array.isArray(materialFilter) ? materialFilter : [materialFilter]) : [],
      priceFilter: priceFilter,
      keyword: keyword,
      colParam: colParam,
      currentPage: page,
      totalPages: totalPages,
      pages: pages,
      queryPrefix: queryPrefix,
      queryPrefixNoCol: queryPrefixNoCol,
      isHome: false
    });
  } catch (err) {
    next(err);
  }
});



router.get('/wishlist', async function(req, res, next){
  try {
    if(!req.user) return res.redirect('/login');
    const wishlist = await Wishlist.find({ user: req.user._id }).populate('product');
    res.render('home/wishlist', { wishlist: wishlist.map(w => w.toObject()) });
  } catch (err) { next(err); }
});

router.get('/wishlist/add/:id', async function(req, res, next){
  try {
    if(!req.user) return res.redirect('/login');
    const existingWishlist = await Wishlist.findOne({ user: req.user._id, product: req.params.id });
    if(!existingWishlist){
      await new Wishlist({ user: req.user._id, product: req.params.id }).save();
    } else {
      await Wishlist.deleteOne({ _id: existingWishlist._id });
    }
    res.redirect('back');
  } catch (err) { next(err); }
});

router.get('/wishlist/remove/:id', async function(req, res, next){
  try {
    await Wishlist.deleteOne({ _id: req.params.id });
    res.redirect('/wishlist');
  } catch (err) { next(err); }
});

async function processSuccessfulPayment(order) {
  const updatedOrder = await Order.findOneAndUpdate(
    {
      _id: order._id,
      paymentStatus: { $ne: 'Paid' },
      status: { $ne: 'Paid' }
    },
    {
      $set: {
        status: 'Paid',
        paymentStatus: 'Paid',
        paidAt: new Date()
      }
    },
    { new: true }
  );

  if (!updatedOrder) {
    return { alreadyProcessed: true };
  }

  if (updatedOrder.couponUsed) {
    const coupon = await Coupon.findById(updatedOrder.couponUsed);
    if (coupon && !coupon.usedBy.some(id => id.toString() === updatedOrder.user.toString())) {
      if (coupon.usedCount < coupon.usageLimit) {
        coupon.usedBy.push(updatedOrder.user);
        coupon.usedCount++;
        await coupon.save();
      }
    }
  }

  const user = await User.findById(updatedOrder.user);
  if (user) {
    await sendOrderPaidEmail(updatedOrder, user);
  }

  return { success: true };
}

router.get('/payment/success', async function(req, res) {
  try {
    const { orderCode, status } = req.query;
    if (status !== 'PAID' || !orderCode) {
      req.flash('error_message', 'Payment failed.');
      return res.redirect('/my-orders');
    }
    const order = await Order.findOne({ payosOrderCode: Number(orderCode) });
    if (!order) {
      req.flash('error_message', 'Order not found.');
      return res.redirect('/my-orders');
    }
    
    if (order.status === 'Paid' || order.paymentStatus === 'Paid') {
      req.flash('success_message', 'Payment successful.');
      return res.redirect('/my-orders/' + order._id);
    }
    
    if (order.status !== 'PendingPayment' || order.paymentStatus !== 'Pending') {
      return res.redirect('/my-orders');
    }

    await processSuccessfulPayment(order);

    req.flash('success_message', 'Payment successful.');
    return res.redirect('/my-orders/' + order._id);
  } catch (err) {
    console.error(
        'PAYMENT SUCCESS ERROR:',
        err
    );
    return res.redirect(
        '/my-orders'
    );
  }
});

router.get('/payment/cancel', async function(req, res) {
  try {
    const { orderCode } = req.query;
    if (!orderCode) {
      req.flash(
          'error_message',
          'Payment cancelled.'
      );
      return res.redirect('/my-orders');
    }
    const order = await Order.findOne({
      payosOrderCode: Number(orderCode)
    });
    if (!order) {
      req.flash(
          'error_message',
          'Order not found.'
      );
      return res.redirect('/my-orders');
    }
    // tránh hoàn kho nhiều lần
    if (order.status === 'Cancelled') {

      req.flash(
          'error_message',
          'Order already cancelled.'
      );
      return res.redirect('/my-orders');
    }
    if (order.status === 'PendingPayment') {
      order.status = 'Cancelled';
      order.paymentStatus = 'Failed';

      await order.save();
    }
    req.flash(
        'error_message',
        'Payment cancelled.'
    );
    return res.redirect('/my-orders');
  } catch (err) {
    console.error(
        'PAYMENT CANCEL ERROR:',
        err
    );
    return res.redirect('/my-orders');
  }
});

router.post('/payment/webhook', async (req, res) => {
  try {
    const webhookData = payos.verifyPaymentWebhookData(req.body);
    console.log('[PayOS Webhook]', webhookData.orderCode, webhookData.code);
    
    if (webhookData.code === "00") {
      const order = await Order.findOne({ payosOrderCode: Number(webhookData.orderCode) });
      if (!order) {
        return res.status(200).json({ success: true, message: 'Order not found, skipping' });
      }

      const result = await processSuccessfulPayment(order);
      if (result.alreadyProcessed) {
         return res.status(200).json({ success: true, message: 'Already processed' });
      }
    }

    return res.json({ success: true });
  } catch (err) {
    console.error('[PayOS Webhook Error]', err);
    return res.status(400).json({ success: false, error: 'Invalid webhook data' });
  }
});


router.get('/payment/:id', async function(req,res,next){
  try {
    if (!req.isAuthenticated()) {
      return res.redirect('/login');
    }

    const order = await Order.findOne({
      _id: req.params.id,
      user: req.user._id
    });
    if (!order) {

      req.flash(
          'error_message',
          'Order not found.'
      );

      return res.redirect(
          '/my-orders'
      );
    }
    if (
        order.status === 'PendingPayment' &&
        order.expiredAt &&
        order.expiredAt < new Date()
    ) {

      order.status = 'Cancelled';
      order.paymentStatus = 'Failed';

      await order.save();
      req.flash(
          'error_message',
          'This order has expired.'
      );

      return res.redirect('/my-orders');
    }
    if (
        order.status !== 'PendingPayment' ||
        order.paymentStatus !== 'Pending'
    ) {
      req.flash(
          'error_message',
          'This order cannot be paid.'
      );

      return res.redirect('/my-orders');
    }
    res.render(
        'home/payment',
        {
          order: order.toObject(),
          canPay:
              order.status === 'PendingPayment' && order.paymentStatus === 'Pending'
        }
    );
  } catch(err){
    next(err);
  }
});

router.post('/payment/create/:id', async (req, res, next) => {
  try {
    if (!req.isAuthenticated()) {
      return res.redirect('/login');
    }
    const order = await Order.findOne({
      _id: req.params.id,
      user: req.user._id
    });
    if (!order) {
      req.flash(
          'error_message',
          'Can find your order.'
      );
      return res.redirect('/my-orders');
    }
    if (
        order.status !== 'PendingPayment' ||
        order.paymentStatus !== 'Pending'
    ) {
      req.flash(
          'error_message',
          'This order cannot be paid for..'
      );

      return res.redirect('/my-orders');
    }
    const orderCode = Number(
        `${Date.now()}${Math.floor(
            Math.random() * 1000
        )}`.slice(-12)
    );
    const domain =
        `${req.protocol}://${req.get('host')}`;
    const paymentData = {
      orderCode,
      amount: Math.round(order.totalPrice),
      description:
          `Order ${orderCode}`,
      items: order.items.map(item => ({
        name: item.name.substring(0, 25),
        quantity: item.quantity,
        price: item.price_at_purchase
      })),
      returnUrl:
          `${domain}/payment/success`,
      cancelUrl:
          `${domain}/payment/cancel`
    };
    order.payosOrderCode = orderCode;

    await order.save();

    const result =
        await payos.paymentRequests.create(paymentData);

    return res.redirect(result.checkoutUrl);
    res.redirect(
        result.checkoutUrl
    );
  } catch (err) {

    console.error(
        'PAYOS ERROR:',
        err
    );
    next(err);
  }
});

router.post('/confirm-received/:id', async function(req, res, next) {

  try {
    console.log('1. Route entered');
    console.log('2. req.isAuthenticated():', req.isAuthenticated());
    console.log('3. req.user._id:', req.user ? req.user._id : 'undefined');
    console.log('4. req.params.id:', req.params.id);

    if (!req.isAuthenticated()) {
      req.session.oldUrl = `/order-track/${req.params.id}`;
      console.log('9. Redirect target: /login');
      return res.redirect('/login');
    }

    const order = await Order.findOne({
      _id: req.params.id,
      user: req.user._id
    });

    console.log('5. Whether Order.findOne() returned null:', order === null);

    if (!order) {
      req.flash('error_message', 'Order not found');
      console.log('9. Redirect target: /my-orders');
      return res.redirect('/my-orders');
    }

    console.log('6. order.status before update:', order.status);

    if (order.status !== 'Shipping') {
      req.flash('error_message', 'Order is not in shipping status');
      console.log('9. Redirect target:', '/my-orders/' + order._id);
      return res.redirect('/my-orders/' + order._id);
    }

    order.status = 'Completed';

    console.log('7. Saving...');
    await order.save();
    console.log('8. Saved successfully');

    req.flash(
        'success_message',
        'Order completed successfully'
    );

    console.log('9. Redirect target:', '/my-orders/' + order._id);
    res.redirect('/my-orders/' + order._id);

  } catch(err) {
    console.log('Error occurred:', err);
    next(err);
  }
});

router.get('/review/:id', async function(req,res,next){
      try{
        if(!req.isAuthenticated()){
          return res.redirect('/login');
        }
        const order = await Order.findById(req.params.id);

        if (!order) {
          req.flash('error_message', 'Order not found');
          return res.redirect('/my-orders');
        }

        if (order.user.toString() !== req.user._id.toString()) {
          req.flash('error_message', 'Access denied.');
          return res.redirect('/my-orders');
        }

        if (order.status !== 'Completed') {
          req.flash(
              'error_message',
              'You can only review completed orders.'
          );
          return res.redirect('/my-orders/' + order._id);
        }
        
        const reviews = await Review.find({ order: order._id, user: req.user._id });
        const reviewsMap = {};
        reviews.forEach(r => {
          reviewsMap[r.product.toString()] = {
            rating: r.rating,
            comment: r.comment
          };
        });

        const orderObj = order.toObject();
        orderObj.items = orderObj.items.map(item => {
          const review = reviewsMap[item.product_id.toString()];
          return {
            ...item,
            alreadyReviewed: !!review,
            review: review || null
          };
        });

        res.render(
            'home/review',
            {
              order: orderObj
            }
        );
      }catch(err){
        next(err);
      }
    }
);

router.post('/review/:productId/:orderId', async function(req,res,next){
      try{
        if(!req.isAuthenticated()){
          return res.redirect('/login');
        }
        const order = await Order.findById(req.params.orderId);

        if (!order) {
          req.flash('error_message', 'Order not found.');
          return res.redirect('/my-orders');
        }

        if (order.user.toString() !== req.user._id.toString()) {
          req.flash('error_message', 'Access denied.');
          return res.redirect('/my-orders');
        }

        if (order.status !== 'Completed') {
          req.flash(
              'error_message',
              'You can only review completed orders.'
          );
          return res.redirect('/my-orders/' + order._id);
        }
        const hasProduct = order.items.some(
            item => item.product_id.toString() === req.params.productId
        );

        if (!hasProduct) {
          req.flash('error_message', 'Invalid product.');
          return res.redirect('/my-orders/' + order._id);
        }
        const existingReview = await Review.findOne({
          user: req.user._id,
          order: req.params.orderId,
          product: req.params.productId
        });
        if(existingReview){
          req.flash('error_message', 'You have already reviewed this product.');
          return res.redirect('/review/' + req.params.orderId);
        }
        const comment = req.body.comment.trim();

        if (!comment) {
          req.flash('error_message', 'Comment cannot be empty.');
          return res.redirect(
              '/review/' + req.params.orderId
          );
        }
        await Review.create({
          user: req.user._id,
          product: req.params.productId,
          order: req.params.orderId,
          rating: req.body.rating,
          comment: req.body.comment
        });
        req.flash(
            'success_message',
            'Review submitted successfully'
        );
        res.redirect(
            '/review/' +
            req.params.orderId
        );
      }catch(err){
        next(err);
      }
    }
);

router.get('/profile', async function(req, res, next) {
  try {
    if (!req.isAuthenticated()) {
      return res.redirect('/login');
    }
    res.render(
        'home/profile',
        {
          userProfile: req.user.toObject(),
          activePage: 'profile'
        }
    );
  } catch (err) {
    next(err);
  }
});

router.get('/profile/edit', async function(req,res){
  if(!req.isAuthenticated()){
    return res.redirect('/login');
  }
  res.render(
      'home/edit-profile',
      {
        userProfile: req.user.toObject()
      }
  );
});

router.post('/profile/edit', async function(req,res,next){
  try{
    if(!req.isAuthenticated()){
      return res.redirect('/login');
    }
    await User.findByIdAndUpdate(
        req.user._id,
        {
          firstName: req.body.firstName,
          lastName: req.body.lastName,
          email: req.body.email,
          phone: req.body.phone,
          address: req.body.address
        }
    );

    req.flash(
        'success_message',
        'Profile updated successfully.'
    );
    return res.redirect('/profile');
  }catch(err){
    next(err);
  }
});

router.get('/change-password', function(req, res) {
  if (!req.isAuthenticated()) {
    return res.redirect('/login');
  }
  res.render(
      'home/change-password'
  );
});

router.post('/change-password', async function(req, res, next) {
      try {
        if (!req.isAuthenticated()) {
          return res.redirect('/login');
        }
        const {
          currentPassword,
          newPassword,
          confirmPassword
        } = req.body;
        const user = await User.findById(
                req.user._id
            );
        const matched = await bcryptjs.compare(
                currentPassword,
                user.password
            );
        if (!matched) {
          req.flash(
              'error_message',
              'Current password is incorrect.'
          );

          return res.redirect('/change-password'
          );
        }
        if (
            newPassword !== confirmPassword
        ) {
          req.flash(
              'error_message',
              'Passwords do not match.'
          );
          return res.redirect(
              '/change-password'
          );
        }

        const salt = await bcryptjs.genSalt(10);
        const hash = await bcryptjs.hash(
                newPassword,
                salt
            );
        user.password = hash;
        await user.save();
        req.flash(
            'success_message',
            'Password changed successfully.'
        );
        return res.redirect(
            '/profile'
        );
      } catch(err) {
        next(err);
      }
    }
);

// AI ADVISOR MODULE
let cachedGeminiModel = null;

router.post('/ai-advisor/analyze', async (req, res, next) => {
    try {
        const { customText, sessionState = { currentStep: 'init', occasion: '', recipient: '', budget: '' } } = req.body;
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
            return res.status(500).json({ error: 'GEMINI_API_KEY chưa được cấu hình.' });
        }

        if (!customText || customText.trim() === '') {
            return res.status(400).json({ error: 'Vui lòng nhập câu hỏi của bạn.' });
        }

        // BƯỚC PHÂN LOẠI INTENT (Ý ĐỊNH) ĐỂ TỐI ƯU HÓA API VÀ QUẢN LÝ STATE
        const text = customText.toLowerCase().trim();
        let state = { ...sessionState };
        
        // KIỂM TRA SHORT-CIRCUIT CHO CÁC QUICK REPLIES
        if (text === 'quà sinh nhật' || text === 'sinh nhật') {
            state.occasion = 'sinh nhật';
            state.currentStep = 'ask_recipient';
            return res.json({ 
                advice: "Bạn đang tìm quà sinh nhật cho ai ạ?", 
                products: [],
                quickReplies: ["Người yêu", "Mẹ", "Chị em", "Bản thân"],
                sessionState: state
            });
        }
        if (text === 'cầu hôn') {
            state.occasion = 'cầu hôn';
            state.currentStep = 'ask_budget';
            return res.json({ 
                advice: "Nhẫn cầu hôn thật lãng mạn! Bạn dự định ngân sách khoảng bao nhiêu ạ?", 
                products: [],
                quickReplies: ["Dưới 5 triệu", "5 - 10 triệu", "Trên 10 triệu"],
                sessionState: state
            });
        }
        if (state.currentStep === 'ask_recipient' && text.length < 20) {
            state.recipient = customText;
            state.currentStep = 'ask_budget';
            return res.json({ 
                advice: `Tuyệt vời! Một món quà cho ${customText} thật ý nghĩa. Bạn định dành khoảng ngân sách bao nhiêu ạ?`, 
                products: [],
                quickReplies: ["Dưới 2 triệu", "2 - 5 triệu", "Trên 5 triệu"],
                sessionState: state
            });
        }

        const shoppingRegex = /(mua|tìm|quà|nhẫn|vòng|dây chuyền|bông tai|đồng hồ|sinh nhật|cầu hôn|kỷ niệm|ngân sách|triệu|nghìn|trăm|vàng|bạc|kim cương|sapphire|đá|giá|tư vấn|xem)/i;
        const greetingRegex = /(xin chào|hello|hi|chào|cảm ơn|cám ơn|bye|tạm biệt)/i;

        if (!shoppingRegex.test(text) && state.currentStep === 'init') {
            if (/(cảm ơn|cám ơn|thanks)/i.test(text)) {
                return res.json({ advice: "Dạ không có gì ạ! Luna Jewelry luôn sẵn lòng hỗ trợ bạn.", products: [], sessionState: state });
            }
            if (/(bye|tạm biệt)/i.test(text)) {
                return res.json({ advice: "Dạ tạm biệt bạn! Hẹn gặp lại bạn tại Luna Jewelry nhé.", products: [], sessionState: state });
            }
            if (greetingRegex.test(text)) {
                return res.json({ 
                    advice: "Dạ, Luna Assistant xin chào bạn! Mình có thể giúp gì cho bạn trong việc tìm kiếm trang sức ngày hôm nay ạ?", 
                    products: [],
                    quickReplies: ["Quà sinh nhật", "Cầu hôn", "Trang sức nữ", "Dưới 2 triệu"],
                    sessionState: state
                });
            }
            return res.json({ 
                advice: "Mình đang muốn tìm trang sức cho dịp nào ạ?", 
                products: [],
                quickReplies: ["Quà sinh nhật", "Trang sức đi tiệc", "Dưới 2 triệu"],
                sessionState: state
            });
        }

        // Tích hợp Session State vào Text để Gemini hiểu ngữ cảnh
        let fullContextText = customText;
        if (state.occasion || state.recipient) {
            fullContextText = `Khách hàng đang tìm trang sức cho dịp ${state.occasion || 'bình thường'}, dành cho ${state.recipient || 'bản thân'}. Tin nhắn mới: "${customText}"`;
        }

        // BƯỚC 1: TRÍCH XUẤT RULE-BASED TỪ NODE.JS (Thay thế hoàn toàn AI Extract JSON)
        const query = { status: true };
        
        // Extract Categories
        const categoriesMatches = fullContextText.match(/(nhẫn|vòng|dây chuyền|bông tai|khuyên tai|đồng hồ|lắc)/gi);
        if (categoriesMatches && categoriesMatches.length > 0) {
            query.name = { $regex: categoriesMatches.join('|'), $options: 'i' };
        }
        
        // Extract Materials
        const materialsMatches = fullContextText.match(/(vàng|bạc|bạch kim|kim cương|sapphire|ngọc trai|đá)/gi);
        if (materialsMatches && materialsMatches.length > 0) {
            query.description = { $regex: materialsMatches.join('|'), $options: 'i' };
        }
        
        // Extract Budget
        let budgetValue = null;
        const budgetMatch = fullContextText.match(/(\d+)\s*(triệu|tr|ngàn|nghìn|k)\b/i);
        if (budgetMatch) {
            const num = parseInt(budgetMatch[1]);
            const unit = budgetMatch[2].toLowerCase();
            if (unit === 'triệu' || unit === 'tr') budgetValue = num * 1000000;
            if (unit === 'ngàn' || unit === 'nghìn' || unit === 'k') budgetValue = num * 1000;
        }
        if (budgetValue) {
            query.salePrice = { $lte: budgetValue };
        }

        // BƯỚC 2: QUERY DATABASE
        const recommendedProducts = await Product.find(query)
            .populate('category')
            .populate('brand')
            .limit(6);

        if (recommendedProducts.length > 0) {
            console.log("=== DEBUG SẢN PHẨM ===");
            console.log(recommendedProducts[0]);
            console.log("======================");
        }

        // BƯỚC 3: DÙNG AI CHỈ ĐỂ SINH VĂN BẢN TỰ NHIÊN (NLG)
        const prompt = `Khách hàng nhắn: "${fullContextText}"
Hệ thống đã quét kho và tìm thấy ${recommendedProducts.length} sản phẩm phù hợp.
Hãy đóng vai chuyên gia tư vấn trang sức Luna Assistant.
Nhiệm vụ: Viết TỐI ĐA 2 CÂU (KHÔNG QUÁ 60 TỪ) tư vấn lịch sự, thân thiện bằng tiếng Việt để giới thiệu hoặc hỏi thêm ý khách.
Lệnh bắt buộc: 
- BẠN BẮT BUỘC PHẢI ĐẶT CÂU TRẢ LỜI DÀNH CHO KHÁCH VÀO TRONG THẺ <response>...</response>. Ví dụ: <response>Chào bạn, bạn muốn tìm hiểu nhẫn hay vòng tay ạ?</response>.
- TUYỆT ĐỐI KHÔNG viết ra quá trình suy nghĩ ra ngoài thẻ <response>.
- KHÔNG markdown, KHÔNG JSON.`;

        // DYNAMIC MODEL DISCOVERY & TESTING
        let selectedModel = cachedGeminiModel;
        
        if (!selectedModel) {
            try {
                const modelsRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
                const modelsData = await modelsRes.json();
                const allModels = modelsData.models || [];
                
                const validModels = allModels.filter(m => {
                    if (!m.supportedGenerationMethods || !m.supportedGenerationMethods.includes('generateContent')) return false;
                    const name = m.name.toLowerCase();
                    if (name.includes('image') || name.includes('tts') || name.includes('audio') || name.includes('robotics') || name.includes('deep-research') || name.includes('computer-use')) return false;
                    return true;
                });

                for (const m of validModels) {
                    try {
                        const testUrl = `https://generativelanguage.googleapis.com/v1beta/${m.name}:generateContent?key=${apiKey}`;
                        const testRes = await fetch(testUrl, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                contents: [{ parts: [{ text: "Hello" }] }],
                                generationConfig: { maxOutputTokens: 5 }
                            })
                        });
                        
                        if (testRes.status === 200) {
                            const testData = await testRes.json();
                            if (!testData.error) {
                                selectedModel = m.name;
                                cachedGeminiModel = selectedModel;
                                break;
                            }
                        }
                    } catch(e) {}
                }
            } catch(err) {
                console.error("Error fetching models list:", err);
            }
        }

        if (!selectedModel) {
            return res.status(500).json({ error: 'Không tìm thấy model AI khả dụng.' });
        }

        // GỌI AI LẤY LỜI TƯ VẤN
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/${selectedModel}:generateContent?key=${apiKey}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: { temperature: 0.3 }
            })
        });

        const data = await response.json();
        if (data.error) throw new Error(data.error.message);

        let aiAdvice = data.candidates[0].content.parts[0].text.trim();

        // Xóa sạch quá trình suy nghĩ (Chain of Thought) nếu AI lỡ in ra
        const responseMatch = aiAdvice.match(/<response>([\s\S]*?)<\/response>/i);
        if (responseMatch) {
            aiAdvice = responseMatch[1].trim();
        } else {
            // Backup: Lấy đoạn text sau các từ khóa thường gặp
            const splitKeywords = ['Final Polish:', 'Final Text:', 'Final String:', 'Result:', 'Kết quả:'];
            for (let kw of splitKeywords) {
                if (aiAdvice.includes(kw)) {
                    aiAdvice = aiAdvice.split(kw).pop().trim();
                    break;
                }
            }
            // Backup 2: Lấy dòng cuối cùng nếu có nhiều dòng (thường dòng cuối là câu chốt)
            const lines = aiAdvice.split('\n').map(l => l.trim()).filter(l => l.length > 0);
            if (lines.length > 1) {
                aiAdvice = lines[lines.length - 1];
            }
        }
        
        // Xóa bớt các dấu markdown còn sót lại
        aiAdvice = aiAdvice.replace(/[*#]/g, '').trim();



        res.json({
            advice: aiAdvice,
            products: recommendedProducts,
            sessionState: state
        });

    } catch (err) {
        console.error("AI Advisor Error:", err);
        res.status(500).json({ error: 'Internal server error.' });
    }
});

module.exports = router;
