const Product = require("../models/Product");

async function generateSKU() {

    const total =
        await Product.countDocuments();

    return "SKU-" +
        String(total + 1)
            .padStart(6, "0");

}

module.exports = {
    generateSKU
};