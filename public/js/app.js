// Main Application Module
const App = (function () {
    let products = [];
    let currentCategory = 'all';

    const productsGrid    = document.getElementById('products-grid');
    const categoryButtons = document.querySelectorAll('.category-btn');
    const navLinks        = document.querySelectorAll('.nav-links a');
    const exploreBtn      = document.getElementById('explore-btn');

    function init() {
        loadProducts();
        setupEventListeners();
    }

    async function loadProducts() {
        showLoading();
        try {
            const response = await fetch('/products');
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            if (!data.success) throw new Error(data.message || 'Failed to load products');
            products = data.products;
            displayProducts(products);
        } catch (error) {
            console.error('Error loading products:', error);
            showError('Failed to load products. Please try again.');
        }
    }

    function displayProducts(list) {
        productsGrid.innerHTML = '';
        if (list.length === 0) {
            productsGrid.innerHTML = `
                <div class="no-products">
                    <i class="fas fa-search"></i>
                    <h3>No products found</h3>
                    <p>Try selecting a different category</p>
                </div>`;
            return;
        }
        list.forEach(p => productsGrid.appendChild(createProductCard(p)));
    }

    function createProductCard(product) {
        const card = document.createElement('div');
        card.className = 'product-card';
        card.dataset.id = product.id;
        card.dataset.category = product.category;

        const imagePath = product.image || 'images/products/placeholder.jpg';
        const stockStatus = getStockStatus(product.stock);
        const isOutOfStock = product.stock === 0;
        const colors = ['#3498db', '#2ecc71', '#e74c3c', '#f39c12', '#9b59b6', '#1abc9c'];
        const bg = colors[parseInt(product.id) % colors.length];

        card.innerHTML = `
            <div class="product-image" style="background-color:${bg}">
                <img src="${imagePath}" alt="${product.name}"
                     onerror="this.onerror=null;this.src='images/placeholder.jpg'">
                ${isOutOfStock ? '<div class="out-of-stock-overlay">Out of Stock</div>' : ''}
            </div>
            <div class="product-info">
                <div class="product-category">${product.category}</div>
                <h3 class="product-name">${product.name}</h3>
                <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
                    <span style="background:#ecf0f1;padding:4px 10px;border-radius:15px;font-size:0.85rem;">
                        <i class="fas fa-tag"></i> ${product.brand}
                    </span>
                    <span style="background:#ecf0f1;padding:4px 10px;border-radius:15px;font-size:0.85rem;">
                        <i class="fas fa-palette"></i> ${product.color}
                    </span>
                    <span style="background:#ecf0f1;padding:4px 10px;border-radius:15px;font-size:0.85rem;">
                        <i class="fas fa-shoe-prints"></i> EU ${product.size}
                    </span>
                </div>
                <div class="product-price">$${product.price.toFixed(2)}</div>
                <div class="product-stock stock-${stockStatus.status}">
                    <i class="fas ${stockStatus.icon}"></i> ${stockStatus.text}
                </div>
                ${getAddToCartButtonHTML(product)}
                <button class="view-details" data-id="${product.id}">
                    <i class="fas fa-info-circle"></i> View Details
                </button>
            </div>`;

        if (!isOutOfStock) {
            card.querySelector('.add-to-cart').addEventListener('click', () => Cart.addToCart(product));
        }
        card.querySelector('.view-details').addEventListener('click', () => showProductDetails(product.id));
        return card;
    }

    function getStockStatus(stock) {
        if (stock === 0) return { status: 'out', text: 'Out of Stock', icon: 'fa-times-circle' };
        if (stock <= 5) return { status: 'low', text: `Low Stock (${stock} left)`, icon: 'fa-exclamation-triangle' };
        return { status: 'high', text: `In Stock (${stock} available)`, icon: 'fa-check-circle' };
    }

    function getAddToCartButtonHTML(product) {
        if (product.stock === 0) {
            return `<button class="add-to-cart disabled" disabled><i class="fas fa-ban"></i> Out of Stock</button>`;
        }
        if (product.stock <= 5) {
            return `<button class="add-to-cart low-stock" data-id="${product.id}"><i class="fas fa-exclamation-triangle"></i> Low Stock – Buy Now</button>`;
        }
        return `<button class="add-to-cart" data-id="${product.id}"><i class="fas fa-cart-plus"></i> Add to Cart</button>`;
    }

    function filterByCategory(category) {
        currentCategory = category;
        categoryButtons.forEach(btn => btn.classList.toggle('active', btn.dataset.category === category));
        navLinks.forEach(link => link.classList.toggle('active', link.dataset.category === category));
        displayProducts(category === 'all' ? products : products.filter(p => p.category === category));
    }

    async function showProductDetails(productId) {
        try {
            const response = await fetch(`/product/${productId}`);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            if (data.success) {
                displayProductModal(data.product);
            } else {
                const cached = products.find(p => p.id === productId);
                if (cached) displayProductModal(cached);
            }
        } catch {
            const cached = products.find(p => p.id === productId);
            if (cached) displayProductModal(cached);
        }
    }

    function displayProductModal(product) {
        const modal = document.getElementById('product-modal');
        const modalBody = document.getElementById('modal-body');
        const stockStatus = getStockStatus(product.stock);

        modalBody.innerHTML = `
            <div class="modal-product">
                <div class="modal-image">
                    <img src="${product.image || 'images/placeholder.jpg'}" alt="${product.name}"
                         onerror="this.src='images/placeholder.jpg'" style="width:100%;border-radius:8px;">
                </div>
                <div class="modal-details">
                    <div class="product-category">${product.category}</div>
                    <h2>${product.name}</h2>
                    <p style="color:#6b7280;margin:8px 0 16px;">${product.description}</p>
                    <div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:16px;">
                        <span style="background:#ecf0f1;padding:6px 12px;border-radius:20px;font-size:0.9rem;">
                            <i class="fas fa-tag"></i> ${product.brand}
                        </span>
                        <span style="background:#ecf0f1;padding:6px 12px;border-radius:20px;font-size:0.9rem;">
                            <i class="fas fa-palette"></i> ${product.color}
                        </span>
                        <span style="background:#ecf0f1;padding:6px 12px;border-radius:20px;font-size:0.9rem;">
                            <i class="fas fa-shoe-prints"></i> EU ${product.size}
                        </span>
                    </div>
                    <div class="product-price" style="font-size:1.6rem;margin-bottom:12px;">$${product.price.toFixed(2)}</div>
                    <div class="product-stock stock-${stockStatus.status}" style="margin-bottom:20px;">
                        <i class="fas ${stockStatus.icon}"></i> ${stockStatus.text}
                    </div>
                    ${product.stock > 0
                        ? `<button class="add-to-cart modal-add-btn btn-primary" data-id="${product.id}" style="width:100%;padding:14px;font-size:1rem;">
                               <i class="fas fa-cart-plus"></i> Add to Cart
                           </button>`
                        : `<button class="btn-primary" disabled style="width:100%;padding:14px;background:#9ca3af;cursor:not-allowed;">
                               <i class="fas fa-ban"></i> Out of Stock
                           </button>`}
                </div>
            </div>`;

        if (product.stock > 0) {
            modalBody.querySelector('.modal-add-btn').addEventListener('click', () => {
                Cart.addToCart(product);
                closeModal();
            });
        }

        modal.classList.add('active');
        modal.querySelector('.close-modal').onclick = closeModal;
        modal.onclick = e => { if (e.target === modal) closeModal(); };
    }

    function closeModal() {
        document.getElementById('product-modal').classList.remove('active');
    }

    function showLoading() {
        productsGrid.innerHTML = `
            <div class="loading-spinner">
                <i class="fas fa-spinner fa-spin"></i>
                <p>Loading products...</p>
            </div>`;
    }

    function showError(message) {
        productsGrid.innerHTML = `
            <div class="error-message" style="text-align:center;padding:40px;">
                <i class="fas fa-exclamation-triangle" style="font-size:2rem;color:#ef4444;"></i>
                <h3>Something went wrong</h3>
                <p>${message}</p>
                <button class="btn-primary retry-btn" style="margin-top:16px;">Retry</button>
            </div>`;
        productsGrid.querySelector('.retry-btn').addEventListener('click', loadProducts);
    }

    function setupEventListeners() {
        categoryButtons.forEach(btn => btn.addEventListener('click', () => filterByCategory(btn.dataset.category)));
        navLinks.forEach(link => {
            link.addEventListener('click', e => {
                if (link.dataset.category) {
                    e.preventDefault();
                    filterByCategory(link.dataset.category);
                    document.querySelector('.products-section').scrollIntoView({ behavior: 'smooth' });
                }
            });
        });
        if (exploreBtn) {
            exploreBtn.addEventListener('click', () => {
                document.querySelector('.products-section').scrollIntoView({ behavior: 'smooth' });
            });
        }
    }

    return { init, filterByCategory, showProductDetails };
})();

document.addEventListener('DOMContentLoaded', App.init);
