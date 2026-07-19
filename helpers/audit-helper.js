const AuditLog = require('../models/AuditLog');

/**
 * Log an admin action.
 * @param {Object} req - The Express request object to extract admin info
 * @param {String} moduleName - The module name (e.g., 'User', 'Product')
 * @param {String} action - The action performed (e.g., 'Create', 'Edit', 'Delete')
 * @param {String} target - The target of the action (e.g., Object ID or code)
 * @param {String} description - A short description of the action
 */
async function logAdminAction(req, moduleName, action, target, description) {
    try {
        if (!req.user || !req.user._id) return;
        await AuditLog.create({
            admin: req.user._id,
            module: moduleName,
            action: action,
            target: target ? target.toString() : 'Unknown',
            description: description
        });
    } catch (e) {
        console.error('Audit Log Error:', e);
    }
}

module.exports = {
    logAdminAction
};
