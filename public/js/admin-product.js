document.addEventListener("DOMContentLoaded", function() {
    // Thumbnail Preview
    const thumbnailInput = document.querySelector('input[name="image"]');
    const thumbnailPreviewDiv = document.getElementById('thumbnailPreview');
    
    if (thumbnailInput && thumbnailPreviewDiv) {
        thumbnailInput.addEventListener('change', function(e) {
            thumbnailPreviewDiv.innerHTML = '';
            if (e.target.files && e.target.files.length > 0) {
                const file = e.target.files[0];
                const reader = new FileReader();
                reader.onload = function(e) {
                    const img = document.createElement('img');
                    img.src = e.target.result;
                    img.className = 'product-thumbnail-preview';
                    thumbnailPreviewDiv.appendChild(img);
                }
                reader.readAsDataURL(file);
            }
        });
    }

    // Gallery Preview
    const galleryInput = document.querySelector('input[name="images"]');
    const galleryPreviewDiv = document.getElementById('galleryPreview');
    
    if (galleryInput && galleryPreviewDiv) {
        galleryInput.addEventListener('change', function(e) {
            galleryPreviewDiv.innerHTML = '';
            if (e.target.files && e.target.files.length > 0) {
                const files = e.target.files;
                Array.from(files).forEach(file => {
                    const reader = new FileReader();
                    reader.onload = function(e) {
                        const div = document.createElement('div');
                        div.className = 'preview-item';
                        const img = document.createElement('img');
                        img.src = e.target.result;
                        div.appendChild(img);
                        galleryPreviewDiv.appendChild(div);
                    }
                    reader.readAsDataURL(file);
                });
            }
        });
    }

    // Variant Handling
    const addSizeBtn = document.getElementById('add-size-btn');
    if (addSizeBtn) {
        addSizeBtn.addEventListener('click', function() {
            const container = document.getElementById('variant-wrapper');
            const row = document.createElement('div');
            row.className = 'form-row mb-3 variant-item align-items-center';
            row.innerHTML = createVariantRow();
            container.appendChild(row);
        });
    }

    const variantWrapper = document.getElementById('variant-wrapper');
    if (variantWrapper) {
        variantWrapper.addEventListener('click', function(e) {
            const btn = e.target.closest('.remove-size-btn');
            if (btn) {
                const rows = document.querySelectorAll('.variant-item');
                if (rows.length > 1) {
                    btn.closest('.variant-item').remove();
                } else {
                    alert('Phải có ít nhất một phân loại kích cỡ!');
                }
            }
        });
    }

    // Custom File Label Update
    document.addEventListener('change', function(e) {
        if (e.target.classList.contains('custom-file-input')) {
            const files = e.target.files;
            const label = e.target.nextElementSibling;
            
            if (files && files.length > 0) {
                if (files.length > 1) {
                    label.innerText = 'Đã chọn ' + files.length + ' ảnh';
                } else {
                    label.innerText = files[0].name;
                }
            } else {
                label.innerText = 'Chọn tệp';
            }
        }
    });

    function createVariantRow() {
        return `
            <div class="col-5">
                <div class="input-group">
                    <div class="input-group-prepend">
                        <span class="input-group-text"><i class="fe fe-maximize-2"></i></span>
                    </div>
                    <input type="text" name="sizes[]" class="form-control" placeholder="Kích cỡ" required>
                </div>
            </div>
            <div class="col-5">
                <div class="input-group">
                    <div class="input-group-prepend">
                        <span class="input-group-text"><i class="fe fe-package"></i></span>
                    </div>
                    <input type="number" name="quantities[]" class="form-control" placeholder="Số lượng" min="0" value="0" required>
                </div>
            </div>
            <div class="col-2">
                <button type="button" class="btn btn-outline-danger btn-block remove-size-btn" style="height: calc(1.5em + 0.75rem + 2px);">
                    <i class="fe fe-trash-2"></i>
                </button>
            </div>
        `;
    }
});
