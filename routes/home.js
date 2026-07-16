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

    const reviews = await Review.find({ status: true })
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

    const allReviewsForStats = await Review.find({ product: product._id, status: true }).select('rating').lean();
    let totalRating = 0;
    allReviewsForStats.forEach(r => { totalRating += r.rating; });
    const totalReviewCount = allReviewsForStats.length;
    const avgRating = totalReviewCount > 0 ? (totalRating / totalReviewCount).toFixed(1) : 0;

    const page = parseInt(req.query.page) || 1;
    const limit = 5;
    const skip = (page - 1) * limit;

    const productReviews = await Review.find({ product: product._id, status: true })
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
    const reviews = await Review.find({ status: true })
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

    const query = { status: true };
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
    const priceFilter = req.query.price;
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
    else if (colParam === 'sale') query = query.sort({ salePrice: 1 });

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

module.exports = router;