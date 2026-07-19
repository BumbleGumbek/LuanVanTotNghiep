(function () {
    document.addEventListener('DOMContentLoaded', function () {
        const form = document.getElementById('product-search-form');
        const input = document.getElementById('product-search-input');
        const dropdown = document.getElementById('product-search-autocomplete');

        if (!form || !input || !dropdown) {
            return;
        }

        const debounceDelay = 300;
        let debounceTimer = null;
        let activeRequest = null;

        function closeDropdown() {
            dropdown.innerHTML = '';
            dropdown.classList.remove('is-open');
            input.setAttribute('aria-expanded', 'false');
        }

        function openDropdown() {
            dropdown.classList.add('is-open');
            input.setAttribute('aria-expanded', 'true');
        }

        function renderProducts(products) {
            dropdown.innerHTML = '';

            if (!products.length) {
                closeDropdown();
                return;
            }

            products.forEach(function (product) {
                const item = document.createElement('button');
                item.type = 'button';
                item.className = 'product-search-autocomplete__item';
                item.setAttribute('role', 'option');

                const image = document.createElement('img');
                image.className = 'product-search-autocomplete__image';
                image.src = product.image || '/img/placeholder.png';
                image.alt = product.name || 'Sản phẩm';
                image.loading = 'lazy';

                const name = document.createElement('span');
                name.className = 'product-search-autocomplete__name';
                name.textContent = product.name || '';

                item.appendChild(image);
                item.appendChild(name);

                item.addEventListener('click', function () {
                    window.location.href = product.url || ('/product-detail/' + product._id);
                });

                dropdown.appendChild(item);
            });

            openDropdown();
        }

        async function fetchProducts(keyword) {
            if (activeRequest) {
                activeRequest.abort();
            }

            activeRequest = new AbortController();

            const response = await fetch('/api/products/autocomplete?keyword=' + encodeURIComponent(keyword), {
                headers: {
                    'Accept': 'application/json'
                },
                signal: activeRequest.signal
            });

            if (!response.ok) {
                throw new Error('Autocomplete request failed');
            }

            return response.json();
        }

        input.addEventListener('input', function () {
            const keyword = input.value.trim();

            clearTimeout(debounceTimer);

            if (!keyword) {
                closeDropdown();
                return;
            }

            debounceTimer = setTimeout(async function () {
                try {
                    const data = await fetchProducts(keyword);

                    if (input.value.trim() !== keyword) {
                        return;
                    }

                    renderProducts(Array.isArray(data.products) ? data.products : []);
                } catch (err) {
                    if (err.name !== 'AbortError') {
                        closeDropdown();
                    }
                }
            }, debounceDelay);
        });

        input.addEventListener('keydown', function (event) {
            if (event.key === 'Escape') {
                closeDropdown();
            }
        });

        document.addEventListener('click', function (event) {
            if (!form.contains(event.target) && !dropdown.contains(event.target)) {
                closeDropdown();
            }
        });
    });
})();
