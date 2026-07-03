var express = require('express');
var router = express.Router();

const StockImport = require('../models/StockImport');

router.all('/*', function (req, res, next) {
    res.app.locals.layout = 'admin';
    next();
});

/* [GET] /admin/stock-import */
router.get('/', async function (req, res, next) {

    try {

        const keyword = (req.query.keyword || '').trim();

        let query = {};

        if (keyword) {

            query = {
                $or: [
                    {
                        importCode: {
                            $regex: keyword,
                            $options: 'i'
                        }
                    }
                ]
            };

        }

        const imports = await StockImport.find(query)
            .populate({
                path: 'product',
                populate: [
                    { path: 'brand' },
                    { path: 'category' }
                ]
            })
            .populate('supplier')
            .populate('importedBy')
            .sort({
                createdAt: -1
            });

        res.render('admin/stock-import/index', {
            plainImport: imports.map(item => item.toObject()),
            keyword
        });

    } catch (err) {

        console.error(err);
        next(err);

    }

});


/* [GET] /admin/stock-import/:id */
router.get('/:id', async function (req, res, next) {

    try {

        const stockImport = await StockImport.findById(req.params.id)

            .populate({
                path: 'product',
                populate: [
                    { path: 'brand' },
                    { path: 'category' }
                ]
            })

            .populate('supplier')

            .populate('importedBy')

            .populate('importRequest');

        if (!stockImport) {

            req.flash(
                'error_message',
                'Stock import not found.'
            );

            return res.redirect('/admin/stock-import');

        }

        res.render(
            'admin/stock-import/detail',
            {
                stockImport: stockImport.toObject()
            }
        );

    } catch (err) {

        console.error(err);
        next(err);

    }

});

module.exports = router;