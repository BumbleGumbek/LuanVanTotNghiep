/**
 * Helper parse form-data array since multer doesn't parse bracket notations.
 * Converts flat object keys like "items[0][quantityRequested]" into an array of objects.
 */
function parseNestedItems(body) {
    const items = [];
    for (const key of Object.keys(body)) {
        // match items[<index>][<prop>]
        const match = key.match(/^items\[(\d+)\]\[([^\]]+)\]$/);
        if (match) {
            const index = parseInt(match[1], 10);
            const prop = match[2];
            if (!items[index]) {
                items[index] = {};
            }
            items[index][prop] = body[key];
        }
    }
    // Filter out empty slots if any
    return items.filter(Boolean);
}

module.exports = {
    parseNestedItems
};
