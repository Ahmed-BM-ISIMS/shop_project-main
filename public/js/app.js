// Main Application Module
const App = (function () {
    let products = [];
    let currentCategory = 'all';

    const productsGrid = document.getElementById('products-grid');
    const categoryButtons = document.querySelectorAll('.category-btn');
    const navLinks = document.querySelectorAll('.nav-links a');
    const exploreBtn = document.getElementById('explore-btn');

    function init() {
        loadProducts();
        setupEventListeners();
    }

    async function loadProducts() {
        try {
            showLoading();
            const response = await fetch('/products');

            if (!response.ok) {
                throw new Error(`HTTP error! Status: ${response.status}`);
            }

            const data = await response.json();

            if (data.success) {
                products = data.products;
                displayProducts(products);
            } else {
                throw new Error(data.message || 'Failed to load products');
            }
        } catch (error) {
            console.error('Error loading products:', error);
            showError('Failed to load products. Please try again later.');
        }
    }

    function displayProducts(productsToShow) {
        productsGrid.innerHTML = '';

        if (productsToShow.length === 0) {
            productsGrid.innerHTML = `
                <div class="no-products">
                    <i class="fas fa-search"></i>
                    <h3>No products found</h3>
                    <p>Try selecting a different category</p>
                </div>
            `;
            return;
        }

        productsToShow.forEach(product => {
            const productCard = createProductCard(product);
            productsGrid.appendChild(productCard);
        });
    }

    function createProductCard(product) {
        const card = document.createElement('div');
        card.className = 'product-card';
        card.dataset.id = product.id;
        card.dataset.category = product.category;

        const imagePath = product.image || 'images/products/placeholder.jpg';
        const stockStatus = getStockStatus(product.stock);
        const stockClass = `stock-${stockStatus.status}`;
        const isOutOfStock = product.stock === 0;

        const colors = ['#3498db', '#2ecc71', '#e74c3c', '#f39c12', '#9b59b6', '#1abc9c'];
        const colorIndex = parseInt(product.id) % colors.length;
        const backgroundColor = colors[colorIndex];

        card.innerHTML = `
            <div class="product-image" style="background-color: ${backgroundColor}">
                <img src="${imagePath}" alt="${product.name}" 
                     onerror="this.onerror=null; this.src='images/placeholder.jpg'; this.alt='${product.name}'">
                <div class="image-fallback" style="display: none;">
                    <i class="fas fa-shoe-prints"></i>
                    <span class="fallback-text">${product.name.substring(0, 15)}...</span>
                </div>
                ${isOutOfStock ? '<div class="out-of-stock-overlay">Out of Stock</div>' : ''}
            </div>
            <div class="product-info">
                <div class="product-category">${product.category}</div>
                <h3 class="product-name">${product.name}</h3>
                <div style="display: flex; gap: 10px; margin-bottom: 10px; flex-wrap: wrap;">
                    <span style="background: #ecf0f1; padding: 4px 10px; border-radius: 15px; font-size: 0.85rem;">
                        <i class="fas fa-tag"></i> ${product.brand}
                    </span>
                    <span style="background: #ecf0f1; padding: 4px 10px; border-radius: 15px; font-size: 0.85rem;">
                        <i class="fas fa-palette"></i> ${product.color}
                    </span>
                    <span style="background: #ecf0f1; padding: 4px 10px; border-radius: 15px; font-size: 0.85rem;">
                        <i class="fas fa-shoe-prints"></i> EU ${product.size}
                    </span>
                </div>
                <div class="product-price">$${product.price.toFixed(2)}</div>
                <div class="product-stock ${stockClass}">
                    <i class="fas ${stockStatus.icon}"></i>
                    ${stockStatus.text}
                </div>
                ${getAddToCartButtonHTML(product)}
                <button class="view-details" data-id="${product.id}">
                    <i class="fas fa-info-circle"></i> View Details
                </button>
            </div>
        `;

        if (!isOutOfStock) {
            const addToCartBtn = card.querySelector('.add-to-cart');
            addToCartBtn.addEventListener('click', () => {
                Cart.addToCart(product);
            });
        }

        const viewDetailsBtn = card.querySelector('.view-details');
        viewDetailsBtn.addEventListener('click', () => {
            showProductDetails(product.id);
        });

        return card;
    }

    function getStockStatus(stock) {
        if (stock === 0) {
            return {
                status: 'out',
                text: 'Out of Stock',
                icon: 'fa-times-circle'
            };
        } else if (stock <= 5) {
            return {
                status: 'low',
                text: `Low Stock (${stock} left)`,
                icon: 'fa-exclamation-triangle'
            };
        } else if (stock <= 10) {
            return {
                status: 'medium',
                text: `In Stock (${stock} available)`,
                icon: 'fa-check-circle'
            };
        } else {
            return {
                status: 'high',
                text: `In Stock (${stock} available)`,
                icon: 'fa-check-circle'
            };
        }
    }

    function getAddToCartButtonHTML(product) {
        if (product.stock === 0) {
            return `<button class="add-to-cart disabled" disabled>
                <i class="fas fa-ban"></i> Out of Stock
            </button>`;
        } else if (product.stock <= 5) {
            return `<button class="add-to-cart low-stock" data-id="${product.id}">
                <i class="fas fa-exclamation-triangle"></i> Low Stock - Buy Now
            </button>`;
        } else {
            return `<button class="add-to-cart" data-id="${product.id}">
                <i class="fas fa-cart-plus"></i> Add to Cart
            </button>`;
        }
    }

    function filterByCategory(category) {
        currentCategory = category;

        categoryButtons.forEach(btn => {
            if (btn.dataset.category === category) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });

        navLinks.forEach(link => {
            if (link.dataset.category === category) {
                link.classList.add('active');
            } else {
                link.classList.remove('active');
            }
        });

        let filteredProducts;
        if (category === 'all') {
            filteredProducts = products;
        } else {
            filteredProducts = products.filter(p => p.category === category);
        }

        displayProducts(filteredProducts);
    }

    async function showProductDetails(productId) {
        try {
            const response = await fetch(`/product/${productId}`);

            if (!response.ok) {
                throw new Error(`HTTP error! Status: ${response.status}`);
            }

            const data = await response.json();

            if (data.success) {
                displayProductModal(data.product);
            } else {
                throw new Error(data.message || 'Failed to load product details');
            }
        } catch (error) {
            console.error('Error loading product details:', error);
            const product = products.find(p => p.id === productId);
            if (product) {
                displayProductModal(product);
            } else {
                alert('Failed to load product details. Please try again.');
            }
        }
    }

    function displayProductModal(product) {
        const modal = document.getElementById('product-modal');
        const modalBody = document.getElementById('modal-body');

        const stockStatus = getStockStatus(product.stock);
        const isOutOfStock = product.stock === 0;
        const imagePath = product.image || 'images/placeholder.jpg';

       modalBody.innerHTML = `
            <div class="product-details">
                <div class="product-details-image">
                    <img src="${imagePath}" alt="${product.name}" 
                         onerror="this.onerror=null; this.src='images/placeholder.jpg'; this.alt='${product.name}'">
                    <div class="image-fallback" style="display: none;">
                        <i class="fas fa-shoe-prints"></i>
                    </div>
                    ${isOutOfStock ? '<div class="out-of-stock-overlay">Out of Stock</div>' : ''}
                </div>
                <div class="product-details-info">
                    <div class="product-details-category">${product.category}</div>
                    <h2>${product.name}</h2>
                    <div style="margin: 15px 0; display: flex; gap: 10px; flex-wrap: wrap;">
                        <span style="background: #3498db; color: white; padding: 6px 15px; border-radius: 20px; font-size: 0.9rem; font-weight: 600;">
                            <i class="fas fa-tag"></i> ${product.brand}
                        </span>
                        <span style="background: #2ecc71; color: white; padding: 6px 15px; border-radius: 20px; font-size: 0.9rem; font-weight: 600;">
                            <i class="fas fa-palette"></i> ${product.color}
                        </span>
                        <span style="background: #e74c3c; color: white; padding: 6px 15px; border-radius: 20px; font-size: 0.9rem; font-weight: 600;">
                            <i class="fas fa-shoe-prints"></i> Size: EU ${product.size}
                        </span>
                    </div>
                    <div class="product-details-price">$${product.price.toFixed(2)}</div>
                    
                    <div class="product-stock-details ${stockStatus.status}">
                        <i class="fas ${stockStatus.icon}"></i>
                        <span class="stock-text">${stockStatus.text}</span>
                    </div>
                    
                    <p class="product-details-description">
                        ${product.description || 'Premium quality footwear with exceptional comfort and style.'}
                    </p>
                    
                    ${isOutOfStock ?
                        `<div class="out-of-stock-message">
                            <p><i class="fas fa-clock"></i> This product is currently out of stock. Check back soon!</p>
                            <button class="notify-me" data-id="${product.id}">
                                <i class="fas fa-bell"></i> Notify Me When Available
                            </button>
                        </div>` :
                        `<button class="add-to-cart btn-primary" data-id="${product.id}" style="padding: 12px 25px;">
                            <i class="fas fa-cart-plus"></i> Add to Cart (${product.stock} available)
                        </button>`
                    }
                </div>
            </div>
        `;

        if (!isOutOfStock) {
            const addToCartBtn = modalBody.querySelector('.add-to-cart');
            addToCartBtn.addEventListener('click', () => {
                Cart.addToCart(product);
                closeModal();
            });
        } else {
            const notifyBtn = modalBody.querySelector('.notify-me');
            notifyBtn.addEventListener('click', () => {
                notifyWhenAvailable(product.id, product.name);
            });
        }

        modal.classList.add('active');

        const closeModalBtn = modal.querySelector('.close-modal');
        closeModalBtn.addEventListener('click', closeModal);

        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                closeModal();
            }
        });
    }

    function notifyWhenAvailable(productId, productName) {
        const email = prompt(`Enter your email to be notified when ${productName} is back in stock:`);
        if (email && email.includes('@')) {
            alert(`Thank you! We'll notify you at ${email} when ${productName} is back in stock.`);
        } else if (email) {
            alert('Please enter a valid email address.');
        }
    }

    function closeModal() {
        const modal = document.getElementById('product-modal');
        modal.classList.remove('active');
    }

    function showLoading() {
        productsGrid.innerHTML = `
            <div class="loading-spinner">
                <i class="fas fa-spinner fa-spin"></i>
                <p>Loading products...</p>
            </div>
        `;
    }

    function showError(message) {
        productsGrid.innerHTML = `
            <div class="error-message">
                <i class="fas fa-exclamation-triangle"></i>
                <h3>Something went wrong</h3>
                <p>${message}</p>
                <button class="btn-primary retry-btn">Retry</button>
            </div>
        `;

        const retryBtn = productsGrid.querySelector('.retry-btn');
        retryBtn.addEventListener('click', loadProducts);
    }

    function setupEventListeners() {
        categoryButtons.forEach(button => {
            button.addEventListener('click', () => {
                const category = button.dataset.category;
                filterByCategory(category);
            });
        });

        navLinks.forEach(link => {
            link.addEventListener('click', (e) => {
                if (link.dataset.category) {
                    e.preventDefault();
                    const category = link.dataset.category;
                    filterByCategory(category);

                    document.querySelector('.products-section').scrollIntoView({
                        behavior: 'smooth'
                    });
                }
            });
        });

        if (exploreBtn) {
            exploreBtn.addEventListener('click', () => {
                document.querySelector('.products-section').scrollIntoView({
                    behavior: 'smooth'
                });
            });
        }
    }

    return {
        init: init,
        filterByCategory: filterByCategory,
        showProductDetails: showProductDetails
    };
})();

document.addEventListener('DOMContentLoaded', App.init);