var express = require('express');
var router = express.Router();
const { logAdminAction } = require('../helpers/audit-helper');
const User = require('../models/User');
const bcryptjs = require('bcryptjs');
const Supplier = require('../models/Supplier');

router.all('/*', function (req, res, next) {
    res.app.locals.layout = 'admin';
    next();
});

router.get('/', async function (req, res, next) {
    try {
        const keyword = req.query.keyword || '';
        const selectedRole = req.query.role || '';

        let filter = {
            role: {
                $in: [
                    'customer',
                    'warehouse',
                    'supplier',
                    'store_manager'
                ]
            }
        };

        if (selectedRole) {
            filter.role = selectedRole;
        }

        if (keyword) {
            filter.$or = [
                { firstName: { $regex: keyword, $options: 'i' } },
                { lastName: { $regex: keyword, $options: 'i' } },
                { email: { $regex: keyword, $options: 'i' } }
            ];
        }

        const users = await User.find(filter).populate('supplierId');
        
        res.render('admin/user/index', {
            plainUser: users.map(user => {
                const uObj = user.toObject();
                if (uObj.supplierId) {
                    uObj.supplierName = uObj.supplierId.name;
                } else {
                    uObj.supplierName = 'N/A';
                }
                return uObj;
            }),
            keyword,
            selectedRole
        });
    } catch (err) {
        console.error("Error retrieving user list:", err);
        next(err);
    }
});


router.get('/admins', async function(req, res, next) {
    try {
        const keyword = req.query.keyword || '';
        let filter = {
            role: 'admin'
        };

        if (keyword) {
            filter.$or = [
                { firstName: { $regex: keyword, $options: 'i' } },
                { lastName: { $regex: keyword, $options: 'i' } },
                { email: { $regex: keyword, $options: 'i' } }
            ];
        }

        const admins = await User.find(filter);
        res.render('admin/user/admin-list', {
            plainUser: admins.map(user => user.toObject()),
            keyword
        });
    } catch (err) {
        next(err);
    }
});

router.get('/create', async function (req, res, next) {
    try {
        const suppliers = await Supplier.find({ status: true });
        res.render('admin/user/create', {
            plainSupplier: suppliers.map(s => s.toObject())
        });
    } catch (err) {
        next(err);
    }
});

router.post('/create', async function (req, res, next) {
    try {
        const salt = await bcryptjs.genSalt(10);
        const hash = await bcryptjs.hash(req.body.password, salt);

        const newUser = new User({
            firstName: req.body.firstName,
            lastName: req.body.lastName,
            email: req.body.email,
            password: hash,
            role: req.body.role || 'customer',
            supplierId: req.body.role === 'supplier' ? req.body.supplierId : null,
            status: req.body.status === 'true'
        });
        await newUser.save();
        res.redirect('/users');
    } catch (error) {
        console.error("Error adding new user:", error);
        next(error);
    }
});


router.get('/edit/:id', async function (req, res, next) {
    try {
        const user = await User.findById(req.params.id);
        if (!user) return res.status(404).send('User not found');

        const suppliers = await Supplier.find({ status: true });
        const selectedSupplierId = user.supplierId ? user.supplierId.toString() : '';

        res.render('admin/user/edit', {
            title: 'Edit User',
            user: user.toObject(),
            selectedSupplierId: selectedSupplierId,
            plainSupplier: suppliers.map(s => {
                const sObj = s.toObject();
                sObj._idStr = s._id.toString();
                return sObj;
            })
        });
    } catch (err) {
        console.error("Error loading user edit information:", err);
        next(err);
    }
});

router.post('/edit/:id', async function (req, res, next) {
    try {
        const user = await User.findById(req.params.id);
        if (!user) return res.status(404).send('User not found');

        const oldRole = user.role;
        const oldStatus = user.status;

        user.firstName = req.body.firstName;
        user.lastName = req.body.lastName;
        user.email = req.body.email;
        if (req.body.password) {
            const salt = await bcryptjs.genSalt(10);
            user.password = await bcryptjs.hash(req.body.password, salt);
        }
        user.role = req.body.role;
        user.supplierId = req.body.role === 'supplier' ? req.body.supplierId : null;
        user.status = req.body.status === 'true';

        await user.save();

        if (oldRole !== user.role) {
            await logAdminAction(req, 'User', 'Đổi Role', user._id, `Đổi role từ ${oldRole} sang ${user.role} cho user ${user.email}`);
        }
        if (oldStatus !== user.status) {
            const actionStr = user.status ? 'Mở khóa tài khoản' : 'Khóa tài khoản';
            await logAdminAction(req, 'User', actionStr, user._id, `${actionStr} user ${user.email}`);
        }

        res.redirect('/users');
    } catch (err) {
        console.error("Error saving user edit information:", err);
        res.redirect('back');
    }
});

router.post('/delete/:id', async function (req, res, next) {
    try {
        await User.findByIdAndDelete(req.params.id);
        res.redirect('back');
    } catch (err) {
        console.error("Error deleting user from the system:", err);
        next(err);
    }
});

module.exports = router;