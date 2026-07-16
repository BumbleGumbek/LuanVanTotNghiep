let rfqItemIndex = 0;
let currentEditingIndex = null;

// Lấy danh sách options sản phẩm từ template trong DOM
function getProductsOptions() {
    return document.getElementById('product-options-template').innerHTML;
}

// Thêm một dòng sản phẩm mới vào bảng
function addRow() {
    const tbody = document.getElementById('rfq-items-tbody');
    if (!tbody) return;
    
    const rowHtml = `
        <tr class="rfq-item-row" id="row-${rfqItemIndex}">
            <td class="stt">${tbody.children.length + 1}</td>
            <td>
                <div class="product-selection-container d-flex align-items-center">
                    <select name="items[${rfqItemIndex}][product]" class="form-control form-control-sm product-select mr-2" onchange="handleProductChange(this, ${rfqItemIndex})" required style="max-width: 250px;">
                        <option value="">-- Chọn sản phẩm --</option>
                        ${getProductsOptions()}
                    </select>
                    <button type="button" class="btn btn-sm btn-outline-primary" onclick="openNewProductModal(${rfqItemIndex})">
                        <i class="fa fa-plus"></i> Mới
                    </button>
                </div>
                <div class="draft-product-info text-success font-weight-bold mt-1" style="display:none;">
                    <span class="draft-name-text"></span>
                    <span class="badge badge-warning ml-1">Mới</span>
                </div>
                <input type="hidden" name="items[${rfqItemIndex}][draftProductName]" class="draft-name-input">
                <input type="hidden" name="items[${rfqItemIndex}][brand]" class="brand-input">
                <input type="hidden" name="items[${rfqItemIndex}][shortDescription]" class="draft-short-desc">
                <input type="hidden" name="items[${rfqItemIndex}][description]" class="draft-desc">
            </td>
            <td>
                <span class="brand-display text-muted">--</span>
            </td>
            <td>
                <select name="items[${rfqItemIndex}][size]" class="form-control form-control-sm size-select" required>
                    <option value="">-- Size --</option>
                </select>
            </td>
            <td>
                <input type="number" name="items[${rfqItemIndex}][quantityRequested]" class="form-control form-control-sm text-right" required min="1" value="1">
            </td>
            <td class="text-center">
                <button type="button" class="btn btn-sm btn-outline-danger" onclick="removeRow(this)">
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="currentColor" class="bi bi-trash3 text-danger" viewBox="0 0 16 16">
                        <path d="M6.5 1h3a.5.5 0 0 1 .5.5v1H6v-1a.5.5 0 0 1 .5-.5M11 2.5v-1A1.5 1.5 0 0 0 9.5 0h-3A1.5 1.5 0 0 0 5 1.5v1H1.5a.5.5 0 0 0 0 1h.538l.853 10.66A2 2 0 0 0 4.885 16h6.23a2 2 0 0 0 1.994-1.84l.853-10.66h.538a.5.5 0 0 0 0-1zm1.958 1-.846 10.58a1 1 0 0 1-.997.92h-6.23a1 1 0 0 1-.997-.92L3.042 3.5zm-7.487 1a.5.5 0 0 1 .528.47l.5 8.5a.5.5 0 0 1-.998.06L5 5.03a.5.5 0 0 1 .47-.53Zm5.058 0a.5.5 0 0 1 .47.53l-.5 8.5a.5.5 0 1 1-.998-.06l.5-8.5a.5.5 0 0 1 .528-.47M8 4.5a.5.5 0 0 1 .5.5v8.5a.5.5 0 0 1-1 0V5a.5.5 0 0 1 .5-.5"></path>
                    </svg>
                </button>
            </td>
        </tr>
    `;
    tbody.insertAdjacentHTML('beforeend', rowHtml);
    rfqItemIndex++;
}

// Xử lý khi chọn sản phẩm có sẵn
function handleProductChange(select, index) {
    const row = document.getElementById(`row-${index}`);
    if (!row) return;
    const option = select.options[select.selectedIndex];
    const brandDisplay = row.querySelector('.brand-display');
    const sizeSelect = row.querySelector('.size-select');
    const draftNameInput = row.querySelector('.draft-name-input');
    const brandInput = row.querySelector('.brand-input');

    if (!select.value) {
        brandDisplay.textContent = '--';
        sizeSelect.innerHTML = '<option value="">-- Size --</option>';
        draftNameInput.value = '';
        brandInput.value = '';
        return;
    }

    const name = option.getAttribute('data-name');
    const brandId = option.getAttribute('data-brand');
    const brandName = option.getAttribute('data-brand-name');
    const sizesStr = option.getAttribute('data-sizes') || '';

    // Lưu các thông tin snapshot
    draftNameInput.value = name;
    brandInput.value = brandId;

    // Hiển thị thương hiệu
    brandDisplay.textContent = brandName;

    // Tách kích cỡ và điền vào dropdown
    const sizes = sizesStr.split(',').map(s => s.trim()).filter(s => s !== '');
    let sizeOptions = '<option value="">-- Size --</option>';
    sizes.forEach(s => {
        sizeOptions += `<option value="${s}">${s}</option>`;
    });
    sizeSelect.innerHTML = sizeOptions;
}

// Xóa một dòng trong bảng
function removeRow(button) {
    const row = button.closest('tr');
    if (row) {
        row.remove();
        recalculateSTT();
    }
}

// Tính toán lại số thứ tự (STT) sau khi xóa dòng
function recalculateSTT() {
    const rows = document.querySelectorAll('#rfq-items-tbody tr');
    rows.forEach((row, idx) => {
        const sttCell = row.querySelector('.stt');
        if (sttCell) sttCell.textContent = idx + 1;
    });
}

// Mở modal tạo sản phẩm mới cho dòng cụ thể
function openNewProductModal(index) {
    currentEditingIndex = index;
    
    // Clear dữ liệu modal
    document.getElementById('modal-product-name').value = '';
    document.getElementById('modal-size').value = '';
    document.getElementById('modal-short-description').value = '';
    document.getElementById('modal-description').value = '';
    document.getElementById('modal-image').value = '';

    // Đổ danh sách thương hiệu động từ template các sản phẩm
    const brandSelect = document.getElementById('modal-brand-id');
    const brandsMap = new Map();
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = getProductsOptions();
    tempDiv.querySelectorAll('option').forEach(opt => {
        const id = opt.getAttribute('data-brand');
        const name = opt.getAttribute('data-brand-name');
        if (id && name) {
            brandsMap.set(id, name);
        }
    });
    
    let brandOptions = '<option value="">-- Chọn thương hiệu --</option>';
    brandsMap.forEach((name, id) => {
        brandOptions += `<option value="${id}">${name}</option>`;
    });
    brandSelect.innerHTML = brandOptions;

    // Hiển thị modal qua jQuery Bootstrap
    $('#newProductModal').modal('show');
}

// Lưu dữ liệu từ modal xuống dòng tương ứng dưới dạng snapshot
function saveNewProductModal() {
    if (currentEditingIndex === null) return;

    const name = document.getElementById('modal-product-name').value.trim();
    const brandSelect = document.getElementById('modal-brand-id');
    const brandId = brandSelect.value;
    const brandName = brandSelect.options[brandSelect.selectedIndex].text;
    const size = document.getElementById('modal-size').value.trim();
    const shortDesc = document.getElementById('modal-short-description').value.trim();
    const desc = document.getElementById('modal-description').value.trim();

    if (!name || !brandId || !size) {
        alert('Vui lòng nhập đầy đủ các trường bắt buộc (*)');
        return;
    }

    const row = document.getElementById(`row-${currentEditingIndex}`);
    if (!row) return;
    
    // Lưu thông tin vào các input ẩn
    row.querySelector('.draft-name-input').value = name;
    row.querySelector('.brand-input').value = brandId;
    row.querySelector('.draft-short-desc').value = shortDesc;
    row.querySelector('.draft-desc').value = desc;

    // Ẩn thanh chọn sản phẩm có sẵn, hiện thông tin sản phẩm mới
    row.querySelector('.product-selection-container').style.display = 'none';
    const draftInfo = row.querySelector('.draft-product-info');
    draftInfo.querySelector('.draft-name-text').textContent = name;
    draftInfo.style.display = 'block';

    // Bỏ yêu cầu bắt buộc của select sản phẩm cũ
    row.querySelector('.product-select').removeAttribute('required');

    // Cập nhật thương hiệu lên giao diện
    row.querySelector('.brand-display').textContent = brandName;

    // Gán kích cỡ vào dropdown size
    const sizeSelect = row.querySelector('.size-select');
    sizeSelect.innerHTML = `<option value="${size}" selected>${size}</option>`;

    // Ẩn modal
    $('#newProductModal').modal('hide');
    currentEditingIndex = null;
}

// Tạo sẵn một dòng sản phẩm đầu tiên khi mở trang
document.addEventListener("DOMContentLoaded", function() {
    addRow();
});
