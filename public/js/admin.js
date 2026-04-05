// Admin Module
const Admin = (function() {
    
    // Check if user is admin
    async function checkAdminAccess() {
        const user = Auth.getCurrentUser();
        const token = Auth.getToken();
        
        console.log('Checking admin access...');
        console.log('User:', user);
        console.log('Token:', token ? 'Present' : 'Missing');
        
        if (!user || !token) {
            console.log('No user or token, redirecting to login');
            alert('Please login to access admin panel');
            window.location.href = 'login.html';
            return false;
        }
        
        if (user.role !== 'admin') {
            console.log('User is not admin, redirecting to home');
            alert('Access denied. Admin privileges required.');
            window.location.href = 'index.html';
            return false;
        }
        
        console.log('Admin access granted');
        return { user, token };
    }
    
    // Load admin data
    async function loadAdminData() {
        try {
            const auth = await checkAdminAccess();
            if (!auth) return;
            
            await loadStats(auth.token);
            await loadUsers(auth.token);
            await loadOrders(auth.token);
            await loadProducts(auth.token);
            await loadStockManagement(auth.token);
            
        } catch (error) {
            console.error('Admin data error:', error);
            alert('Failed to load admin data');
        }
    }
    
    // Load statistics
    async function loadStats(token) {
        try {
            const [usersRes, productsRes, ordersRes] = await Promise.all([
                fetch('/api/admin/users', {
                    headers: { 'Authorization': `Bearer ${token}` }
                }),
                fetch('/products'),
                fetch('/api/admin/orders', {
                    headers: { 'Authorization': `Bearer ${token}` }
                })
            ]);
            
            const usersData = await usersRes.json();
            const productsData = await productsRes.json();
            const ordersData = await ordersRes.json();
            
            if (usersData.success && productsData.success && ordersData.success) {
                const stats = {
                    totalUsers: usersData.users.length,
                    totalProducts: productsData.products.length,
                    totalOrders: ordersData.orders.length,
                    totalRevenue: ordersData.orders.reduce((sum, order) => sum + order.total, 0)
                };
                
                displayStats(stats);
            }
            
        } catch (error) {
            console.error('Stats error:', error);
        }
    }
    
    // Display statistics
    function displayStats(stats) {
        const statsContainer = document.getElementById('admin-stats');
        
        statsContainer.innerHTML = `
            <div class="stat-card">
                <div class="stat-icon" style="background-color: #3498db;">
                    <i class="fas fa-users"></i>
                </div>
                <div class="stat-content">
                    <h3>${stats.totalUsers}</h3>
                    <p>Total Users</p>
                </div>
            </div>
            <div class="stat-card">
                <div class="stat-icon" style="background-color: #2ecc71;">
                    <i class="fas fa-shoe-prints"></i>
                </div>
                <div class="stat-content">
                    <h3>${stats.totalProducts}</h3>
                    <p>Total Products</p>
                </div>
            </div>
            <div class="stat-card">
                <div class="stat-icon" style="background-color: #9b59b6;">
                    <i class="fas fa-shopping-cart"></i>
                </div>
                <div class="stat-content">
                    <h3>${stats.totalOrders}</h3>
                    <p>Total Orders</p>
                </div>
            </div>
            <div class="stat-card">
                <div class="stat-icon" style="background-color: #e74c3c;">
                    <i class="fas fa-dollar-sign"></i>
                </div>
                <div class="stat-content">
                    <h3>$${stats.totalRevenue.toFixed(2)}</h3>
                    <p>Total Revenue</p>
                </div>
            </div>
        `;
    }
    
    // Load users
    async function loadUsers(token) {
        try {
            const response = await fetch('/api/admin/users', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            
            if (data.success) {
                displayUsers(data.users);
            }
        } catch (error) {
            console.error('Users error:', error);
        }
    }
    
    // Display users
    function displayUsers(users) {
        const tbody = document.querySelector('#users-table tbody');
        
        tbody.innerHTML = users.map(user => `
            <tr>
                <td>${user.id}</td>
                <td>${user.username}</td>
                <td>${user.email}</td>
                <td>
                    <span class="badge badge-${user.role}">
                        ${user.role}
                    </span>
                </td>
                <td>${new Date(user.createdAt).toLocaleDateString()}</td>
                <td>
                    <button class="btn-sm btn-edit">Edit</button>
                    <button class="btn-sm btn-delete">Delete</button>
                </td>
            </tr>
        `).join('');
    }
    
    // Load orders
    async function loadOrders(token) {
        try {
            const response = await fetch('/api/admin/orders', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            
            if (data.success) {
                displayOrders(data.orders);
            }
        } catch (error) {
            console.error('Orders error:', error);
        }
    }
    
    // Display orders
    function displayOrders(orders) {
        const tbody = document.querySelector('#orders-table tbody');
        
        tbody.innerHTML = orders.map(order => `
            <tr>
                <td>${order.orderId}</td>
                <td>${order.username} (${order.email})</td>
                <td>${order.items.length} items</td>
                <td>$${order.total.toFixed(2)}</td>
                <td>${new Date(order.date).toLocaleDateString()}</td>
                <td>
                    <span class="badge" style="background-color: #2ecc71;">
                        ${order.status}
                    </span>
                </td>
            </tr>
        `).join('');
    }
    
    // Load products
    async function loadProducts(token) {
        try {
            const response = await fetch('/products');
            const data = await response.json();
            
            if (data.success) {
                displayProducts(data.products);
            }
        } catch (error) {
            console.error('Products error:', error);
        }
    }
    
    // Display products
    function displayProducts(products) {
        const tbody = document.querySelector('#products-table tbody');
        
        tbody.innerHTML = products.map(product => `
            <tr>
                <td>${product.id}</td>
                <td>${product.name}</td>
                <td>${product.brand}</td>
                <td>${product.category}</td>
                <td>${product.color}</td>
                <td>${product.size}</td>
                <td>${product.price.toFixed(2)}</td>
                <td>${product.stock}</td>
                <td>
                    <span class="badge ${product.stock > 0 ? 'badge-customer' : ''}" 
                          style="background-color: ${product.stock > 0 ? '#2ecc71' : '#e74c3c'}">
                        ${product.stock > 0 ? 'In Stock' : 'Out of Stock'}
                    </span>
                </td>
            </tr>
        `).join('');
    }
    
    // Load stock management
    async function loadStockManagement(token) {
        try {
            const response = await fetch('/products');
            const data = await response.json();
            
            if (data.success) {
                displayStockManagement(data.products, token);
            }
        } catch (error) {
            console.error('Stock error:', error);
        }
    }
    
    // Display stock management
    function displayStockManagement(products, token) {
        const stockSection = document.getElementById('stock-tab');
        
        stockSection.innerHTML = `
            <div class="stock-management">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 25px;">
                    <h3><i class="fas fa-boxes"></i> Manage Product Stock</h3>
                    <button class="btn-primary" id="add-product-btn" style="padding: 10px 20px;">
                        <i class="fas fa-plus"></i> Add New Product
                    </button>
                </div>
                
                <!-- Add Product Form (hidden by default) -->
                <div id="add-product-form" style="display: none; background: #f8f9fa; padding: 25px; border-radius: 10px; margin-bottom: 25px;">
                    <h4 style="margin-bottom: 20px; color: #2c3e50;">
                        <i class="fas fa-plus-circle"></i> Add New Product
                    </h4>
                    <form id="new-product-form">
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
                            <div class="form-group">
                                <label>Product Name *</label>
                                <input type="text" id="product-name" required class="form-control" placeholder="e.g., Nike Air Max">
                            </div>
                            <div class="form-group">
                                <label>Brand *</label>
                                <input type="text" id="product-brand" required class="form-control" placeholder="e.g., Nike">
                            </div>
                            <div class="form-group">
                                <label>Category *</label>
                                <select id="product-category" required class="form-control">
                                    <option value="">Select Category</option>
                                    <option value="Men">Men</option>
                                    <option value="Women">Women</option>
                                    <option value="Kids">Kids</option>
                                    <option value="Sports">Sports</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Price ($) *</label>
                                <input type="number" id="product-price" required class="form-control" min="0" step="0.01" placeholder="99.99">
                            </div>
                            <div class="form-group">
                                <label>Color *</label>
                                <input type="text" id="product-color" required class="form-control" placeholder="e.g., Black, White">
                            </div>
                            <div class="form-group">
                                <label>Size (EU) *</label>
                                <input type="number" id="product-size" required class="form-control" min="20" max="50" placeholder="42">
                            </div>
                            <div class="form-group">
                                <label>Initial Stock *</label>
                                <input type="number" id="product-stock" required class="form-control" min="0" placeholder="10">
                            </div>
                            <div class="form-group">
                                <label>Image Path *</label>
                                <input type="text" id="product-image" required class="form-control" placeholder="images/products/product.jpg">
                            </div>
                        </div>
                        <div class="form-group" style="margin-top: 15px;">
                            <label>Description *</label>
                            <textarea id="product-description" required class="form-control" rows="3" placeholder="Product description..."></textarea>
                        </div>
                        <div style="margin-top: 20px; display: flex; gap: 10px;">
                            <button type="submit" class="btn-primary" style="padding: 10px 25px;">
                                <i class="fas fa-check"></i> Add Product
                            </button>
                            <button type="button" id="cancel-add-product" class="btn-sm" style="padding: 10px 25px; background: #95a5a6;">
                                <i class="fas fa-times"></i> Cancel
                            </button>
                        </div>
                    </form>
                </div>
                
                <table class="admin-table" id="stock-table">
                    <thead>
                        <tr>
                            <th>Product</th>
                            <th>Brand</th>
                            <th>Color</th>
                            <th>Size (EU)</th>
                            <th>Current Stock</th>
                            <th>New Stock</th>
                            <th>Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${products.map(product => `
                            <tr data-id="${product.id}">
                                <td>${product.name}</td>
                                <td>${product.brand}</td>
                                <td>${product.color}</td>
                                <td>${product.size}</td>
                                <td>${product.stock}</td>
                                <td>
                                    <input type="number" class="stock-input" 
                                           value="${product.stock}" min="0" 
                                           id="stock-${product.id}">
                                </td>
                                <td>
                                    <button class="btn-sm btn-edit update-stock-btn" 
                                            data-id="${product.id}">
                                        Update
                                    </button>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
        
        // Add event listeners
        document.getElementById('add-product-btn').addEventListener('click', () => {
            document.getElementById('add-product-form').style.display = 'block';
            document.getElementById('add-product-btn').style.display = 'none';
        });
        
        document.getElementById('cancel-add-product').addEventListener('click', () => {
            document.getElementById('add-product-form').style.display = 'none';
            document.getElementById('add-product-btn').style.display = 'block';
            document.getElementById('new-product-form').reset();
        });
        
        document.getElementById('new-product-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            await addNewProduct(token);
        });
        
        // Update stock buttons
        document.querySelectorAll('.update-stock-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const productId = e.target.dataset.id;
                const stockInput = document.getElementById(`stock-${productId}`);
                const newStock = parseInt(stockInput.value);
                
                if (isNaN(newStock) || newStock < 0) {
                    alert('Please enter a valid stock number');
                    return;
                }
                
                try {
                    const response = await fetch(`/api/admin/stock/${productId}`, {
                        method: 'PUT',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({ stock: newStock })
                    });
                    
                    const data = await response.json();
                    
                    if (data.success) {
                        alert('Stock updated successfully');
                        loadAdminData();
                    } else {
                        alert('Failed to update stock: ' + data.message);
                    }
                } catch (error) {
                    console.error('Update stock error:', error);
                    alert('Failed to update stock');
                }
            });
        });
    }
    
    // Add new product
    async function addNewProduct(token) {
        const productData = {
            name: document.getElementById('product-name').value,
            brand: document.getElementById('product-brand').value,
            category: document.getElementById('product-category').value,
            price: parseFloat(document.getElementById('product-price').value),
            color: document.getElementById('product-color').value,
            size: parseInt(document.getElementById('product-size').value),
            stock: parseInt(document.getElementById('product-stock').value),
            image: document.getElementById('product-image').value,
            description: document.getElementById('product-description').value
        };
        
        try {
            const response = await fetch('/api/admin/products', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(productData)
            });
            
            const data = await response.json();
            
            if (data.success) {
                alert('Product added successfully!');
                document.getElementById('new-product-form').reset();
                document.getElementById('add-product-form').style.display = 'none';
                document.getElementById('add-product-btn').style.display = 'block';
                loadAdminData();
            } else {
                alert('Failed to add product: ' + data.message);
            }
        } catch (error) {
            console.error('Add product error:', error);
            alert('Failed to add product');
        }
    }
    
    // Initialize tabs
    function initTabs() {
        const tabBtns = document.querySelectorAll('.tab-btn');
        const tabContents = document.querySelectorAll('.tab-content');
        
        tabBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const tabId = btn.dataset.tab;
                
                tabBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                
                tabContents.forEach(content => {
                    content.classList.remove('active');
                    if (content.id === `${tabId}-tab`) {
                        content.classList.add('active');
                    }
                });
            });
        });
    }
    
    // Initialize admin
    async function init() {
        await checkAdminAccess();
        await loadAdminData();
        initTabs();
        
        const logoutBtn = document.getElementById('admin-logout');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', (e) => {
                e.preventDefault();
                Auth.logout();
            });
        }
    }
    
    return {
        init
    };
})();

// Initialize admin dashboard
document.addEventListener('DOMContentLoaded', Admin.init);