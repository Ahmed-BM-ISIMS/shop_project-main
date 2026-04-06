// Admin Panel Module
document.addEventListener('DOMContentLoaded', async function () {

    // ── Guard: server-side protection handles real security.
    //    This is just UX — redirect non-admins immediately.
    const token = localStorage.getItem('token');
    const user  = (() => { try { return JSON.parse(localStorage.getItem('user')); } catch { return null; } })();

    if (!token || !user || user.role !== 'admin') {
        window.location.href = 'login.html';
        return;
    }

    const authHeader = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` };

    // ── Verify token is still valid with the server ──────────────────────────
    try {
        const check = await fetch('/api/auth/me', { headers: { 'Authorization': `Bearer ${token}` } });
        if (!check.ok) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.href = 'login.html';
            return;
        }
        const me = await check.json();
        if (me.user.role !== 'admin') {
            window.location.href = 'index.html';
            return;
        }
    } catch {
        // allow offline access if token exists
    }

    // ── DOM refs ─────────────────────────────────────────────────────────────
    const usernameDisplay  = document.getElementById('admin-username');
    const logoutBtn        = document.getElementById('logout-btn');
    const tabBtns          = document.querySelectorAll('.tab-btn');
    const tabContents      = document.querySelectorAll('.tab-content');
    const productsTable    = document.getElementById('products-table');
    const usersTable       = document.getElementById('users-table');
    const ordersTable      = document.getElementById('orders-table');
    const addProductForm   = document.getElementById('add-product-form');
    const formMessage      = document.getElementById('form-message');

    if (usernameDisplay) usernameDisplay.textContent = user.username;

    // ── Logout ────────────────────────────────────────────────────────────────
    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            localStorage.removeItem('shoeStoreCart');
            window.location.href = 'login.html';
        });
    }

    // ── Tabs ──────────────────────────────────────────────────────────────────
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            tabBtns.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));
            btn.classList.add('active');
            const target = document.getElementById(btn.dataset.tab);
            if (target) target.classList.add('active');
        });
    });

    // ── Load products ─────────────────────────────────────────────────────────
    async function loadProducts() {
        if (!productsTable) return;
        productsTable.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:20px;"><i class="fas fa-spinner fa-spin"></i> Loading...</td></tr>';
        try {
            const res = await fetch('/products');
            const data = await res.json();
            if (!data.success) throw new Error(data.message);

            productsTable.innerHTML = data.products.map(p => `
                <tr>
                    <td>${p.id}</td>
                    <td><img src="${p.image}" alt="${p.name}" style="width:50px;height:50px;object-fit:cover;border-radius:4px;"
                             onerror="this.src='images/placeholder.jpg'"></td>
                    <td>${p.name}</td>
                    <td>$${p.price.toFixed(2)}</td>
                    <td>${p.category}</td>
                    <td>
                        <input type="number" value="${p.stock}" min="0" style="width:70px;padding:4px 6px;border:1px solid #d1d5db;border-radius:4px;"
                               id="stock-${p.id}">
                    </td>
                    <td>
                        <button class="btn-update-stock" data-id="${p.id}" style="background:#2563eb;color:#fff;border:none;padding:6px 12px;border-radius:4px;cursor:pointer;">
                            Update
                        </button>
                    </td>
                </tr>`).join('');

            productsTable.querySelectorAll('.btn-update-stock').forEach(btn => {
                btn.addEventListener('click', async () => {
                    const id = btn.dataset.id;
                    const stockInput = document.getElementById(`stock-${id}`);
                    const stock = parseInt(stockInput.value);
                    if (isNaN(stock) || stock < 0) { showMessage('Invalid stock value.', 'error'); return; }
                    btn.disabled = true;
                    btn.textContent = '...';
                    try {
                        const r = await fetch(`/api/admin/stock/${id}`, {
                            method: 'PUT',
                            headers: authHeader,
                            body: JSON.stringify({ stock })
                        });
                        const d = await r.json();
                        showMessage(d.success ? `Stock updated to ${stock}.` : d.message, d.success ? 'success' : 'error');
                    } catch {
                        showMessage('Network error.', 'error');
                    } finally {
                        btn.disabled = false;
                        btn.textContent = 'Update';
                    }
                });
            });
        } catch (err) {
            productsTable.innerHTML = `<tr><td colspan="7" style="color:red;padding:20px;">Error: ${err.message}</td></tr>`;
        }
    }

    // ── Load users ────────────────────────────────────────────────────────────
    async function loadUsers() {
        if (!usersTable) return;
        usersTable.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:20px;"><i class="fas fa-spinner fa-spin"></i> Loading...</td></tr>';
        try {
            const res = await fetch('/api/admin/users', { headers: authHeader });
            const data = await res.json();
            if (!data.success) throw new Error(data.message);

            if (data.users.length === 0) {
                usersTable.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:20px;">No users found.</td></tr>';
                return;
            }

            usersTable.innerHTML = data.users.map(u => `
                <tr>
                    <td>${u.id}</td>
                    <td>${u.username}</td>
                    <td>${u.email}</td>
                    <td><span style="background:${u.role==='admin'?'#dbeafe':'#d1fae5'};color:${u.role==='admin'?'#1d4ed8':'#065f46'};padding:2px 8px;border-radius:12px;font-size:0.85rem;">${u.role}</span></td>
                    <td>${new Date(u.createdAt).toLocaleDateString()}</td>
                </tr>`).join('');
        } catch (err) {
            usersTable.innerHTML = `<tr><td colspan="5" style="color:red;padding:20px;">Error: ${err.message}</td></tr>`;
        }
    }

    // ── Load orders ───────────────────────────────────────────────────────────
    async function loadOrders() {
        if (!ordersTable) return;
        ordersTable.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:20px;"><i class="fas fa-spinner fa-spin"></i> Loading...</td></tr>';
        try {
            const res = await fetch('/api/admin/orders', { headers: authHeader });
            const data = await res.json();
            if (!data.success) throw new Error(data.message);

            if (data.orders.length === 0) {
                ordersTable.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:20px;">No orders yet.</td></tr>';
                return;
            }

            ordersTable.innerHTML = data.orders.map(o => `
                <tr>
                    <td>${o.orderId}</td>
                    <td>${o.username} (${o.email})</td>
                    <td>${o.items.length} item(s)</td>
                    <td>$${parseFloat(o.total).toFixed(2)}</td>
                    <td>${new Date(o.date).toLocaleString()}</td>
                    <td><span style="background:#d1fae5;color:#065f46;padding:2px 8px;border-radius:12px;font-size:0.85rem;">${o.status}</span></td>
                </tr>`).join('');
        } catch (err) {
            ordersTable.innerHTML = `<tr><td colspan="6" style="color:red;padding:20px;">Error: ${err.message}</td></tr>`;
        }
    }

    // ── Add product ───────────────────────────────────────────────────────────
    if (addProductForm) {
        addProductForm.addEventListener('submit', async function (e) {
            e.preventDefault();
            const submitBtn = addProductForm.querySelector('button[type="submit"]');
            submitBtn.disabled = true;
            submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Adding...';

            const body = {
                name:        document.getElementById('product-name').value.trim(),
                price:       document.getElementById('product-price').value,
                image:       document.getElementById('product-image').value.trim(),
                category:    document.getElementById('product-category').value,
                stock:       document.getElementById('product-stock').value,
                description: document.getElementById('product-description').value.trim(),
                brand:       document.getElementById('product-brand').value.trim(),
                color:       document.getElementById('product-color').value.trim(),
                size:        document.getElementById('product-size').value
            };

            try {
                const res = await fetch('/api/admin/products', {
                    method: 'POST',
                    headers: authHeader,
                    body: JSON.stringify(body)
                });
                const data = await res.json();
                if (data.success) {
                    showMessage(`Product added (ID: ${data.productId})`, 'success');
                    addProductForm.reset();
                    loadProducts();
                } else {
                    showMessage(data.message, 'error');
                }
            } catch {
                showMessage('Network error.', 'error');
            } finally {
                submitBtn.disabled = false;
                submitBtn.innerHTML = '<i class="fas fa-plus"></i> Add Product';
            }
        });
    }

    function showMessage(msg, type) {
        if (!formMessage) return;
        formMessage.textContent = msg;
        formMessage.className = `form-message ${type}`;
        formMessage.style.display = 'block';
        setTimeout(() => { formMessage.style.display = 'none'; }, 4000);
    }

    // ── Initial load ──────────────────────────────────────────────────────────
    loadProducts();
    loadUsers();
    loadOrders();
});
