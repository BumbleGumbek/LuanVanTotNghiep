(function () {
    'use strict';

    /* -------------------------------------------------------
     * Chỉ chạy trên trang RFQ Create
     * ------------------------------------------------------- */
    var form = document.getElementById('rfq-create-form');
    if (!form) return;

    var productArea   = document.getElementById('specific-product-area');
    var radioButtons  = document.querySelectorAll('input[name="requestType"]');
    var btnAddRow     = document.getElementById('btn-add-product-row');
    var tbody         = document.getElementById('specific-products-tbody');
    var rowTemplate   = document.getElementById('product-row-template');

    /* --- Đọc dữ liệu brands & categories từ JSON script tags --- */
    var brands     = [];
    var categories = [];

    try {
        var brandsEl = document.getElementById('brands-data');
        if (brandsEl) brands = JSON.parse(brandsEl.textContent || '[]');
    } catch (e) { brands = []; }

    try {
        var catsEl = document.getElementById('categories-data');
        if (catsEl) {
            var raw = JSON.parse(catsEl.textContent || '[]');
            /* Lọc trùng theo _id */
            var seen = {};
            raw.forEach(function (c) {
                if (c && c._id && !seen[c._id]) {
                    seen[c._id] = true;
                    categories.push(c);
                }
            });
        }
    } catch (e) { categories = []; }

    /* -------------------------------------------------------
     * Show / Hide card sản phẩm theo radio
     * ------------------------------------------------------- */
    function applyRadioState() {
        var selected = document.querySelector('input[name="requestType"]:checked');
        if (!selected) return;

        var inputs = productArea.querySelectorAll('input, select, textarea');

        if (selected.value === 'Specific') {
            productArea.style.display = '';
            inputs.forEach(function(input) { input.disabled = false; });
        } else {
            productArea.style.display = 'none';
            inputs.forEach(function(input) { input.disabled = true; });
        }
    }

    radioButtons.forEach(function (radio) {
        radio.addEventListener('change', applyRadioState);
    });


    /* -------------------------------------------------------
     * Thêm dòng sản phẩm
     * ------------------------------------------------------- */
    var rowIndex = tbody ? tbody.children.length : 0;

    function buildOptions(list) {
        return list.map(function (item) {
            return '<option value="' + item._id + '">' + item.name + '</option>';
        }).join('');
    }

    function addRow() {
        if (!rowTemplate) return;

        var clone = rowTemplate.content.cloneNode(true);
        var tr    = clone.querySelector('tr');

        /* Thay __INDEX__ bằng index thực */
        tr.innerHTML = tr.innerHTML.split('__INDEX__').join(String(rowIndex));
        rowIndex++;

        /* Populate Brand select */
        var brandSel = tr.querySelector('.brand-select');
        if (brandSel && brands.length) {
            brandSel.insertAdjacentHTML('beforeend', buildOptions(brands));
        }

        /* Populate Category select */
        var catSel = tr.querySelector('.category-select');
        if (catSel && categories.length) {
            catSel.insertAdjacentHTML('beforeend', buildOptions(categories));
        }

        /* Nút xóa dòng */
        var btnRemove = tr.querySelector('.btn-remove-row');
        if (btnRemove) {
            btnRemove.addEventListener('click', function () {
                tr.parentNode.removeChild(tr);
            });
        }

        tbody.appendChild(tr);
    }

    if (btnAddRow) {
        btnAddRow.addEventListener('click', addRow);
    }

    if (tbody && tbody.children.length === 0) {
        addRow();
    }

    /* Áp dụng ngay khi load trang, sau khi addRow() đã chạy (nếu có) */
    applyRadioState();

})();
