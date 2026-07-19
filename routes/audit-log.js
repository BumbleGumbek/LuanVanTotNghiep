var express = require('express');
var router = express.Router();
const AuditLog = require('../models/AuditLog');
const { hasRole } = require('../middlewares/authorization');

router.all('/*', function (req, res, next) {
    res.app.locals.layout = 'admin';
    next();
});

router.get('/', hasRole('admin', 'store_manager'), async function (req, res, next) {
    try {
        const { keyword = '', moduleName = '', fromDate, toDate } = req.query;
        let query = {};
        
        if (moduleName) {
            query.module = moduleName;
        }

        if (fromDate || toDate) {
            query.createdAt = {};
            if (fromDate) query.createdAt.$gte = new Date(fromDate);
            if (toDate) {
                const end = new Date(toDate);
                end.setHours(23, 59, 59, 999);
                query.createdAt.$lte = end;
            }
        }

        let logs = await AuditLog.find(query)
            .populate('admin', 'firstName lastName email')
            .sort({ createdAt: -1 })
            .lean();

        if (keyword) {
            const kw = keyword.toLowerCase();
            logs = logs.filter(l => 
                (l.admin && (l.admin.firstName + ' ' + l.admin.lastName).toLowerCase().includes(kw)) ||
                (l.admin && l.admin.email.toLowerCase().includes(kw)) ||
                (l.description && l.description.toLowerCase().includes(kw)) ||
                (l.action && l.action.toLowerCase().includes(kw))
            );
        }

        const modules = await AuditLog.distinct('module');

        res.render('admin/audit-log/index', {
            title: 'Lịch sử hoạt động',
            logs,
            keyword,
            moduleName,
            fromDate,
            toDate,
            modules
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;
