let itemIndex = 0;

function addQuotationRow() {
    const tbody = document.getElementById('quotation-items-tbody');
    if (!tbody) return;
    
    // Tìm index lớn nhất để tránh đè trùng lặp index của mảng name
    const existingRows = tbody.querySelectorAll('tr.quotation-item-row');
    if (existingRows.length > 0) {
        let maxIndex = -1;
        existingRows.forEach(row => {
            const idx = parseInt(row.getAttribute('data-index')) || 0;
            if (idx > maxIndex) maxIndex = idx;
        });
        itemIndex = maxIndex + 1;
    }

    const rowHtml = `
        <tr class="quotation-item-row" id="qrow-${itemIndex}" data-index="${itemIndex}">
            <td class="stt align-middle text-center">${tbody.children.length + 1}</td>
            <td class="align-middle text-center">
                <div class="d-flex flex-column align-items-center">
                    <img class="img-preview mb-2 border rounded" src="" style="width: 70px; height: 70px; object-fit: cover; display: none;">
                    <img class="img-preview quotation-image-preview">
                    <label class="btn btn-sm btn-outline-secondary mb-0 px-2 py-1" style="font-size: 11px; cursor: pointer;">
                        <i class="fa fa-camera"></i> Chọn ảnh
                        <input type="file" name="items[${itemIndex}][image]" accept="image/*" class="d-none" onchange="previewUploadImage(this)">
                    </label>
                </div>
            </td>
            <td class="align-middle">
                <input type="text" name="items[${itemIndex}][proposedProductName]" class="form-control form-control-sm font-weight-bold" value="" required>
            </td>
            <td class="align-middle">
                <input type="text" name="items[${itemIndex}][size]" class="form-control form-control-sm text-center" value="" required>
            </td>
            <td class="align-middle">
                <input type="number" name="items[${itemIndex}][quantityRequested]" class="form-control form-control-sm text-center quantity-requested" value="1" min="1" required>
            </td>
            <td class="align-middle">
                <div class="row no-gutters">
                    <div class="col-12 mb-2">
                        <select name="items[${itemIndex}][brand]" class="form-control form-control-sm" required>
                            <option value="">-- Brand --</option>
                            ${getBrandOptions()}
                        </select>
                    </div>
                    <div class="col-12 mb-2">
                        <select name="items[${itemIndex}][category]" class="form-control form-control-sm" required>
                            <option value="">-- Category --</option>
                            ${getCategoryOptions()}
                        </select>
                    </div>
                    <div class="col-6 pr-1">
                        <input name="items[${itemIndex}][material]" class="form-control form-control-sm" value="" placeholder="Material">
                    </div>
                    <div class="col-6 pl-1">
                        <input name="items[${itemIndex}][filters]" class="form-control form-control-sm" placeholder="Filters" value="">
                    </div>
                </div>
            </td>
            <td class="align-middle">
                <input type="number" name="items[${itemIndex}][proposedPurchasePrice]" class="form-control form-control-sm text-right text-danger font-weight-bold" value="100000" min="1000" step="1000" required>
            </td>
            <td class="align-middle">
                <span class="quotation-total font-weight-bold text-danger">
                    0
                </span>
            </td>
            <td class="align-middle">
                <textarea name="items[${itemIndex}][shortDescription]" class="form-control form-control-sm mb-2" rows="2" placeholder="Short Description..."></textarea>
                <textarea name="items[${itemIndex}][description]" class="form-control form-control-sm" rows="2" placeholder="Detailed Description..."></textarea>
            </td>
            <td class="align-middle">
                <div class="mb-2">
                    <select name="items[${itemIndex}][canSupply]" class="form-control form-control-sm">
                        <option value="true" selected>Có</option>
                        <option value="false">Không</option>
                    </select>
                </div>
                <div>
                    <input type="text" name="items[${itemIndex}][note]" class="form-control form-control-sm" value="" placeholder="Ghi chú...">
                </div>
            </td>
            <td class="align-middle text-center">
                <button type="button" class="border-0 bg-transparent p-0" onclick="removeQuotationRow(this)">
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="currentColor" class="bi bi-trash3 text-danger" viewBox="0 0 16 16">
                        <path d="M6.5 1h3a.5.5 0 0 1 .5.5v1H6v-1a.5.5 0 0 1 .5-.5M11 2.5v-1A1.5 1.5 0 0 0 9.5 0h-3A1.5 1.5 0 0 0 5 1.5v1H1.5a.5.5 0 0 0 0 1h.538l.853 10.66A2 2 0 0 0 4.885 16h6.23a2 2 0 0 0 1.994-1.84l.853-10.66h.538a.5.5 0 0 0 0-1zm1.958 1-.846 10.58a1 1 0 0 1-.997.92h-6.23a1 1 0 0 1-.997-.92L3.042 3.5zm-7.487 1a.5.5 0 0 1 .528.47l.5 8.5a.5.5 0 0 1-.998.06L5 5.03a.5.5 0 0 1 .47-.53Zm5.058 0a.5.5 0 0 1 .47.53l-.5 8.5a.5.5 0 1 1-.998-.06l.5-8.5a.5.5 0 0 1 .528-.47M8 4.5a.5.5 0 0 1 .5.5v8.5a.5.5 0 0 1-1 0V5a.5.5 0 0 1 .5-.5"></path>
                    </svg>
                </button>
            </td>
        </tr>
    `;
    tbody.insertAdjacentHTML('beforeend', rowHtml);

    const row = tbody.lastElementChild;

    updateQuotationRowTotal(row);
}

function removeQuotationRow(button) {
    const row = button.closest('tr');
    if (row) {
        row.remove();
        recalculateQuotationSTT();
    }
}

// Cập nhật lại cột số thứ tự (STT) của bảng
function recalculateQuotationSTT() {
    const rows = document.querySelectorAll('#quotation-items-tbody tr');
    rows.forEach((row, idx) => {
        const sttCell = row.querySelector('.stt');
        if (sttCell) sttCell.textContent = idx + 1;
    });
}

function getBrandOptions() {
    return document.getElementById('brand-options-template').innerHTML;
}

function getCategoryOptions() {
    return document.getElementById('category-options-template').innerHTML;
}

// Xử lý import Excel client-side sử dụng SheetJS
document.getElementById('excelFile')?.addEventListener('change', function(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    // reset input để có thể chọn lại cùng file
    const fileInput = e.target;
    
    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const data = e.target.result;
            const workbook = XLSX.read(data, { type: 'binary' });
            const sheetName = workbook.SheetNames[0];
            const sheet = workbook.Sheets[sheetName];
            
            // Lấy header nguyên gốc
            const rawRows = XLSX.utils.sheet_to_json(sheet, { header: 1 });
            if (rawRows.length <= 1) {
                alert("File Excel trống hoặc không có dữ liệu.");
                fileInput.value = '';
                return;
            }

            // Định nghĩa các alias (tên thay thế) cho từng cột
            const headerAliases = {
                "Tên sản phẩm": ["tên sản phẩm", "product name", "proposedproductname", "tên"],
                "Thương hiệu": ["thương hiệu", "brand"],
                "Danh mục": ["danh mục", "category"],
                "Size": ["size", "kích thước"],
                "Số lượng": ["số lượng", "quantity", "quantityrequested"],
                "Material": ["material", "chất liệu"],
                "Filters": ["filters", "bộ lọc"],
                "Giá": ["giá", "price", "purchase price", "proposedpurchaseprice", "giá nhập"]
            };

            // Hàm chuẩn hóa chuỗi (Xóa khoảng trắng, BOM, viết thường)
            const normalizeString = (str) => {
                if (!str) return "";
                return str.toString().replace(/^\uFEFF/, '').trim().toLowerCase().replace(/\s+/g, '');
            };

            // Chuẩn hóa header của file Excel
            const rawHeader = rawRows[0];
            const headerMap = {}; // key: normalized string, value: original string
            rawHeader.forEach((col) => {
                if (col) {
                    const normCol = normalizeString(col);
                    headerMap[normCol] = col.toString().trim();
                }
            });

            // 1. Validate Header (Kiểm tra theo alias)
            const missingCols = [];
            for (const [standardName, aliases] of Object.entries(headerAliases)) {
                // Xóa khoảng trắng của alias để so khớp cho chuẩn
                const match = aliases.find(alias => headerMap[alias.replace(/\s+/g, '')]);
                if (!match) {
                    missingCols.push(standardName);
                }
            }
            
            if (missingCols.length > 0) {
                alert("Sai cấu trúc file Excel.\nThiếu cột (hoặc sai tên):\n- " + missingCols.join("\n- "));
                fileInput.value = '';
                return;
            }

            // 2. Validate từng dòng
            const errors = [];
            const validData = [];
            
            // Lấy danh sách options hợp lệ. Vì form HTML được render động, template là nguồn dữ liệu duy nhất đáng tin cậy.
            const tempBrandDiv = document.createElement('div');
            const brandTemplate = document.getElementById('brand-options-template');
            if (brandTemplate) tempBrandDiv.innerHTML = brandTemplate.innerHTML;
            const validBrands = Array.from(tempBrandDiv.querySelectorAll('option'))
                .filter(o => o.value)
                .map(o => normalizeString(o.text));
            
            const tempCatDiv = document.createElement('div');
            const catTemplate = document.getElementById('category-options-template');
            if (catTemplate) tempCatDiv.innerHTML = catTemplate.innerHTML;
            const validCats = Array.from(tempCatDiv.querySelectorAll('option'))
                .filter(o => o.value)
                .map(o => normalizeString(o.text));

            // Đọc lại dữ liệu dưới dạng JSON object
            const rows = XLSX.utils.sheet_to_json(sheet);

            const duplicateCheckSet = new Set();
            const warnings = [];

            rows.forEach((row, index) => {
                const lineNum = index + 2; 
                
                // Hàm lấy giá trị linh hoạt theo mảng alias
                const getValueByAlias = (standardName) => {
                    const aliases = headerAliases[standardName] || [standardName.toLowerCase()];
                    const cleanAliases = aliases.map(a => a.replace(/\s+/g, ''));
                    
                    const matchedKey = Object.keys(row).find(k => {
                        const cleanK = normalizeString(k);
                        return cleanAliases.includes(cleanK);
                    });
                    
                    let val = matchedKey ? row[matchedKey] : "";
                    if (val && typeof val === 'string') val = val.replace(/^\uFEFF/, '');
                    return val;
                };

                const name = getValueByAlias("Tên sản phẩm").toString().trim();
                const brand = getValueByAlias("Thương hiệu").toString().trim();
                const category = getValueByAlias("Danh mục").toString().trim();
                const size = getValueByAlias("Size").toString().trim();
                const quantity = getValueByAlias("Số lượng").toString().trim();
                const material = getValueByAlias("Material").toString().trim();
                const filters = getValueByAlias("Filters").toString().trim();
                let priceRaw = getValueByAlias("Giá");
                
                // Bỏ qua dòng hoàn toàn trống
                if (!name && !brand && !category && !size && !priceRaw) return;

                const normBrand = normalizeString(brand);
                const normCategory = normalizeString(category);

                let lineErrors = [];
                
                if (!name) lineErrors.push("Thiếu Tên sản phẩm");
                if (!size) lineErrors.push("Thiếu Size");
                
                // Validate Price: Bỏ dấu phẩy, dấu chấm, khoảng trắng
                let parsedPrice = NaN;
                if (priceRaw !== null && priceRaw !== undefined && priceRaw !== "") {
                    let cleanedPrice = priceRaw.toString().replace(/[,. ]/g, '');
                    parsedPrice = Number(cleanedPrice);
                }

                if (isNaN(parsedPrice) || parsedPrice <= 0) {
                    lineErrors.push(`Giá không hợp lệ (${priceRaw})`);
                }
                
                if (!brand) {
                    lineErrors.push("Thiếu Thương hiệu");
                } else if (!validBrands.includes(normBrand)) {
                    lineErrors.push(`Thương hiệu "${brand}" không tồn tại hệ thống`);
                }

                if (!category) {
                    lineErrors.push("Thiếu Danh mục");
                } else if (!validCats.includes(normCategory)) {
                    lineErrors.push(`Danh mục "${category}" không tồn tại hệ thống`);
                }
                
                if (lineErrors.length > 0) {
                    errors.push(`Dòng ${lineNum}:\n- ${lineErrors.join("\n- ")}`);
                } else {
                    
                    // Cảnh báo trùng lặp (Tên sản phẩm + Size)
                    const uniqueKey = `${name.toLowerCase()}_${size.toLowerCase()}`;
                    if (duplicateCheckSet.has(uniqueKey)) {
                        warnings.push(`Dòng ${lineNum}: Sản phẩm "${name}" (Size ${size}) bị trùng với dòng trước đó.`);
                    } else {
                        duplicateCheckSet.add(uniqueKey);
                    }

                    // Lấy các cột tùy chọn (có thể có hoặc không)
                    const getOptional = (keys) => {
                        const matched = Object.keys(row).find(k => keys.includes(normalizeString(k)));
                        let optVal = matched ? row[matched].toString().trim() : "";
                        return optVal.replace(/^\uFEFF/, '');
                    }
                    
                    validData.push({
                        name, brand: normBrand, category: normCategory, size, quantity, material, filters, price: parsedPrice,
                        shortDesc: getOptional(["môtảngắn", "shortdescription"]),
                        desc: getOptional(["môtảchitiết", "description"]),
                        supply: getOptional(["cóhàng", "cansupply"]),
                        note: getOptional(["ghichú", "note"])
                    });
                }
            });

            // 3. Nếu có lỗi -> Báo lỗi & Dừng. GIỮ NGUYÊN BẢNG CŨ.
            if (errors.length > 0) {
                let errorMsg = `Import thất bại. Phát hiện ${errors.length} dòng lỗi:\n\n`;
                if (errors.length > 10) {
                    errorMsg += errors.slice(0, 10).join("\n\n");
                    errorMsg += `\n\n... và ${errors.length - 10} dòng khác bị lỗi. Vui lòng sửa file rồi thử lại.`;
                } else {
                    errorMsg += errors.join("\n\n");
                }
                alert(errorMsg);
                fileInput.value = '';
                return;
            }

            // 3.5. Hiển thị cảnh báo trùng lặp (nếu có)
            if (warnings.length > 0) {
                let warnMsg = `Phát hiện trùng lặp:\n\n` + warnings.slice(0, 5).join("\n");
                if (warnings.length > 5) warnMsg += `\n... và ${warnings.length - 5} dòng trùng lặp khác.`;
                warnMsg += `\n\nBạn có muốn tiếp tục Import không?`;
                if (!confirm(warnMsg)) {
                    fileInput.value = '';
                    return;
                }
            }

            // 4. Nếu thành công -> Xóa dữ liệu cũ & Map dữ liệu mới
            const tbody = document.getElementById('quotation-items-tbody');
            if (!tbody) return;
            
            tbody.innerHTML = '';
            
            validData.forEach((data, index) => {
                addQuotationRow();
                const currentRow = tbody.querySelector(`tr[data-index="${index}"]`);
                if (currentRow) {
                    currentRow.querySelector('input[name*="proposedProductName"]').value = data.name;
                    currentRow.querySelector('input[name*="quantityRequested"]').value = data.quantity || 1;
                    currentRow.querySelector('input[name*="size"]').value = data.size;
                    currentRow.querySelector('input[name*="material"]').value = data.material || "";
                    currentRow.querySelector('input[name*="filters"]').value = data.filters || "";
                    currentRow.querySelector('input[name*="proposedPurchasePrice"]').value = data.price;
                    updateQuotationRowTotal(currentRow);
                    const shortDesc = currentRow.querySelector('textarea[name*="shortDescription"]');
                    if(shortDesc) shortDesc.value = data.shortDesc;
                    const desc = currentRow.querySelector('textarea[name*="description"]');
                    if(desc) desc.value = data.desc;
                    currentRow.querySelector('input[name*="note"]').value = data.note;
                    
                    const brandSelect = currentRow.querySelector('select[name*="brand"]');
                    if (brandSelect) {
                        for (let opt of brandSelect.options) {
                            if (normalizeString(opt.text) === data.brand) {
                                brandSelect.value = opt.value;
                                break;
                            }
                        }
                    }
                    
                    const catSelect = currentRow.querySelector('select[name*="category"]');
                    if (catSelect) {
                        for (let opt of catSelect.options) {
                            if (normalizeString(opt.text) === data.category) {
                                catSelect.value = opt.value;
                                break;
                            }
                        }
                    }
                    
                    const supplySelect = currentRow.querySelector('select[name*="canSupply"]');
                    if (supplySelect) {
                        const sVal = normalizeString(data.supply);
                        supplySelect.value = (sVal === "không" || sVal === "no" || sVal === "false") ? "false" : "true";
                    }
                }
            });
            
            const fileLabel = document.querySelector('.custom-file-label');
            if (fileLabel) fileLabel.textContent = file.name;
            
            alert(`Đã import thành công ${validData.length} dòng sản phẩm từ file Excel!`);
        } catch (err) {
            console.error(err);
            alert("Lỗi khi xử lý file Excel. Vui lòng kiểm tra lại định dạng file.");
        }
    };
    reader.readAsBinaryString(file);
});
function updateQuotationRowTotal(row) {

    const qty = Number(
        row.querySelector('input[name*="quantityRequested"]').value || 0
    );

    const price = Number(
        row.querySelector('input[name*="proposedPurchasePrice"]').value || 0
    );

    const total = qty * price;

    row.querySelector(".quotation-total").textContent =
        total.toLocaleString("vi-VN");

}
document.addEventListener("input", function (e) {
    if (
        e.target.matches('input[name*="quantityRequested"]') ||
        e.target.matches('input[name*="proposedPurchasePrice"]')
    ) {
        const row = e.target.closest("tr");
        updateQuotationRowTotal(row);
    }
});
document.addEventListener("DOMContentLoaded", function () {

    document.querySelectorAll("#quotation-items-tbody tr")
        .forEach(row => {

            updateQuotationRowTotal(row);

        });

});