// Cart Module
const Cart = (function () {
    let cart = [];

    const cartToggle     = document.getElementById('cart-toggle');
    const closeCartBtn   = document.getElementById('close-cart');
    const cartSidebar    = document.getElementById('cart-sidebar');
    const overlay        = document.getElementById('overlay');
    const cartItemsCont  = document.getElementById('cart-items');
    const cartTotalPrice = document.getElementById('cart-total-price');
    const cartCount      = document.querySelector('.cart-count');
    const checkoutBtn    = document.getElementById('checkout-btn');
    const clearCartBtn   = document.getElementById('clear-cart');

    function init() {
        loadCartFromStorage();
        updateCartUI();
        setupEventListeners();
        injectNotificationStyles();
    }

    function injectNotificationStyles() {
        if (document.getElementById('notification-styles')) return;
        const style = document.createElement('style');
        style.id = 'notification-styles';
        style.textContent = `
            @keyframes slideIn  { from { transform: translateX(120%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
            @keyframes slideOut { from { transform: translateX(0); opacity: 1; } to { transform: translateX(120%); opacity: 0; } }
            .notification {
                position: fixed; top: 20px; right: 20px; color: #fff;
                padding: 14px 20px; border-radius: 6px;
                box-shadow: 0 4px 12px rgba(0,0,0,0.18);
                z-index: 9999; animation: slideIn 0.3s ease; max-width: 320px;
                font-size: 0.95rem; display: flex; align-items: center; gap: 8px;
            }
            .notification.success { background: #10b981; }
            .notification.error   { background: #ef4444; }
            .notification.warning { background: #f59e0b; }
            .notification.info    { background: #3b82f6; }
        `;
        document.head.appendChild(style);
    }

    function loadCartFromStorage() {
        try {
            cart = JSON.parse(localStorage.getItem('shoeStoreCart') || '[]');
        } catch {
            cart = [];
        }
    }

    function saveCartToStorage() {
        localStorage.setItem('shoeStoreCart', JSON.stringify(cart));
    }

    async function checkStock(productId) {
        try {
            const res = await fetch(`/stock/${productId}`);
            if (!res.ok) return null;
            const data = await res.json();
            return data.success ? { available: data.stock, productName: data.productName } : null;
        } catch {
            return null;
        }
    }

    async function addToCart(product, quantity = 1) {
        if (!Auth.isAuthenticated()) {
            showNotification('Please login to add items to cart.', 'warning');
            setTimeout(() => { window.location.href = 'login.html'; }, 1500);
            return;
        }

        const stockInfo = await checkStock(product.id);
        if (!stockInfo) {
            showNotification('Unable to check stock. Please try again.', 'error');
            return;
        }

        const existing = cart.find(i => i.id === product.id);
        const currentQty = existing ? existing.quantity : 0;
        const totalQty = currentQty + quantity;

        if (totalQty > stockInfo.available) {
            showNotification(stockInfo.available === 0
                ? `${product.name} is out of stock!`
                : `Only ${stockInfo.available} left. You already have ${currentQty} in cart.`, 'error');
            return;
        }

        if (existing) {
            existing.quantity += quantity;
        } else {
            cart.push({ id: product.id, name: product.name, price: product.price, image: product.image, quantity, stock: stockInfo.available });
        }

        saveCartToStorage();
        updateCartUI();
        showNotification(`${product.name} added to cart! (${stockInfo.available - totalQty} left)`, 'success');
    }

    function removeFromCart(productId) {
        cart = cart.filter(i => i.id !== productId);
        saveCartToStorage();
        updateCartUI();
    }

    async function updateQuantity(productId, newQty) {
        if (newQty < 1) { removeFromCart(productId); return; }
        const idx = cart.findIndex(i => i.id === productId);
        if (idx === -1) return;
        const stockInfo = await checkStock(productId);
        if (stockInfo && newQty > stockInfo.available) {
            showNotification(`Only ${stockInfo.available} available!`, 'error');
            return;
        }
        cart[idx].quantity = newQty;
        saveCartToStorage();
        updateCartUI();
    }

    function clearCart(silent = false) {
        if (cart.length === 0) { if (!silent) showNotification('Cart is already empty.', 'info'); return; }
        if (silent || confirm('Clear your cart?')) {
            cart = [];
            saveCartToStorage();
            updateCartUI();
            if (!silent) showNotification('Cart cleared!', 'success');
        }
    }

    function calculateTotal() {
        return cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
    }

    function updateCartUI() {
        // Items
        cartItemsCont.innerHTML = '';
        if (cart.length === 0) {
            cartItemsCont.innerHTML = '<p class="empty-cart-message">Your cart is empty</p>';
        } else {
            cart.forEach(item => cartItemsCont.appendChild(createCartItemElement(item)));
        }
        // Total
        cartTotalPrice.textContent = `$${calculateTotal().toFixed(2)}`;
        // Badge
        const totalItems = cart.reduce((s, i) => s + i.quantity, 0);
        cartCount.textContent = totalItems;
        cartCount.style.display = totalItems > 0 ? 'flex' : 'none';
    }

    function createCartItemElement(item) {
        const div = document.createElement('div');
        div.className = 'cart-item';
        const lowStock = item.stock && item.stock <= 5;
        div.innerHTML = `
            <div class="cart-item-image">
                <img src="${item.image || 'images/products/placeholder.jpg'}" alt="${item.name}"
                     onerror="this.src='images/placeholder.jpg'">
            </div>
            <div class="cart-item-details">
                <div class="cart-item-name">${item.name}</div>
                <div class="cart-item-price">$${item.price.toFixed(2)}</div>
                ${lowStock ? `<div class="stock-warning"><i class="fas fa-exclamation-triangle"></i> Only ${item.stock} left</div>` : ''}
                <div class="cart-item-controls">
                    <button class="quantity-btn decrease">-</button>
                    <span class="quantity-value">${item.quantity}</span>
                    <button class="quantity-btn increase">+</button>
                    <button class="remove-item"><i class="fas fa-trash"></i></button>
                </div>
            </div>
        `;
        div.querySelector('.decrease').addEventListener('click', () => updateQuantity(item.id, item.quantity - 1));
        div.querySelector('.increase').addEventListener('click', () => updateQuantity(item.id, item.quantity + 1));
        div.querySelector('.remove-item').addEventListener('click', () => {
            removeFromCart(item.id);
            showNotification(`${item.name} removed from cart.`, 'info');
        });
        return div;
    }

    function toggleCart() {
        cartSidebar.classList.toggle('active');
        overlay.classList.toggle('active');
        document.body.style.overflow = cartSidebar.classList.contains('active') ? 'hidden' : '';
    }

    function closeCartSidebar() {
        cartSidebar.classList.remove('active');
        overlay.classList.remove('active');
        document.body.style.overflow = '';
    }

    async function checkout() {
        const user = Auth.getCurrentUser();
        const token = Auth.getToken();
        if (!user || !token) {
            showNotification('Please login to checkout.', 'warning');
            closeCartSidebar();
            setTimeout(() => { window.location.href = 'login.html'; }, 1500);
            return;
        }
        if (cart.length === 0) { showNotification('Your cart is empty!', 'warning'); return; }

        checkoutBtn.disabled = true;
        checkoutBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing...';

        try {
            const response = await fetch('/order', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({
                    items: cart.map(i => ({ ...i, id: String(i.id), quantity: parseInt(i.quantity) || 1 })),
                    total: calculateTotal()
                })
            });

            const data = await response.json();

            if (data.success) {
                showNotification(`Order #${data.orderId} placed!`, 'success');
                clearCart(true);
                closeCartSidebar();
                if (typeof App !== 'undefined' && App.init) setTimeout(App.init, 800);
            } else if (data.outOfStock) {
                let msg = 'Out of stock:\n';
                data.outOfStock.forEach(i => { msg += `• ${i.productName}: ${i.available} available\n`; });
                alert(msg);
                data.outOfStock.forEach(i => removeFromCart(i.productId));
            } else {
                if (response.status === 401) {
                    showNotification('Session expired. Please login again.', 'error');
                    setTimeout(() => { window.location.href = 'login.html'; }, 2000);
                } else {
                    showNotification(data.message || 'Checkout failed.', 'error');
                }
            }
        } catch {
            showNotification('Network error. Please try again.', 'error');
        } finally {
            checkoutBtn.disabled = false;
            checkoutBtn.innerHTML = '<i class="fas fa-shopping-bag"></i> Proceed to Checkout';
        }
    }

    function showNotification(message, type = 'success') {
        document.querySelectorAll('.notification').forEach(n => n.remove());
        const n = document.createElement('div');
        n.className = `notification ${type}`;
        const icons = { success: 'check-circle', error: 'times-circle', warning: 'exclamation-triangle', info: 'info-circle' };
        n.innerHTML = `<i class="fas fa-${icons[type] || 'info-circle'}"></i> ${message}`;
        document.body.appendChild(n);
        setTimeout(() => {
            n.style.animation = 'slideOut 0.3s ease forwards';
            setTimeout(() => n.remove(), 320);
        }, 3500);
    }

    function setupEventListeners() {
        cartToggle.addEventListener('click', toggleCart);
        closeCartBtn.addEventListener('click', closeCartSidebar);
        overlay.addEventListener('click', closeCartSidebar);
        checkoutBtn.addEventListener('click', checkout);
        clearCartBtn.addEventListener('click', () => clearCart());
    }

    document.addEventListener('DOMContentLoaded', init);

    return { addToCart, removeFromCart, updateQuantity, clearCart, toggleCart };
})();
