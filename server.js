const express = require('express');
const fs = require('fs');
const xml2js = require('xml2js');
const path = require('path');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const session = require('express-session');
const app = express();
const port = 3000;

// JWT Secret Key
const JWT_SECRET = 'your-secret-key-change-this-in-production';

// Middleware setup
app.use(express.json());
app.use(express.static('public'));
app.use(session({
    secret: 'session-secret-key',
    resave: false,
    saveUninitialized: true,
    cookie: { secure: false }
}));

// Authentication middleware
const authenticateToken = (req, res, next) => {
    const token = req.session.token || req.headers['authorization']?.split(' ')[1];
    
    if (!token) {
        return res.status(401).json({ success: false, message: 'Access denied' });
    }
    
    try {
        const verified = jwt.verify(token, JWT_SECRET);
        req.user = verified;
        next();
    } catch (error) {
        res.status(400).json({ success: false, message: 'Invalid token' });
    }
};

const isAdmin = (req, res, next) => {
    if (req.user && req.user.role === 'admin') {
        next();
    } else {
        res.status(403).json({ success: false, message: 'Admin access required' });
    }
};

// Load users from JSON file
function loadUsers() {
    try {
        const data = fs.readFileSync('users.json', 'utf-8');
        return JSON.parse(data);
    } catch (error) {
        const defaultUsers = { users: [] };
        fs.writeFileSync('users.json', JSON.stringify(defaultUsers, null, 2));
        return defaultUsers;
    }
}

// Save users to JSON file
function saveUsers(usersData) {
    fs.writeFileSync('users.json', JSON.stringify(usersData, null, 2));
}

// Parse XML file function
function parseXMLFile(filePath) {
    return new Promise((resolve, reject) => {
        fs.readFile(filePath, 'utf-8', (err, data) => {
            if (err) {
                reject(err);
                return;
            }
            
            const parser = new xml2js.Parser({ explicitArray: false });
            parser.parseString(data, (err, result) => {
                if (err) {
                    reject(err);
                    return;
                }
                resolve(result);
            });
        });
    });
}

// Function to update stock in XML
async function updateStockInXML(productId, newStock) {
    try {
        const xmlData = await parseXMLFile('products.xml');
        const product = xmlData.products.product.find(p => p.$.id === productId);
        if (product) {
            product.stock = newStock.toString();
            const builder = new xml2js.Builder();
            const xml = builder.buildObject(xmlData);
            await fs.promises.writeFile('products.xml', xml);
            return true;
        }
        return false;
    } catch (error) {
        console.error('Error updating stock:', error);
        return false;
    }
}

// Function to add new product to XML
async function addProductToXML(productData) {
    try {
        const xmlData = await parseXMLFile('products.xml');
        
        // Get highest ID and increment
        const products = Array.isArray(xmlData.products.product) 
            ? xmlData.products.product 
            : [xmlData.products.product];
        
        const maxId = Math.max(...products.map(p => parseInt(p.$.id)));
        const newId = (maxId + 1).toString();
        
        const newProduct = {
            $: { id: newId },
            name: productData.name,
            price: productData.price.toString(),
            image: productData.image,
            category: productData.category,
            stock: productData.stock.toString(),
            description: productData.description,
            brand: productData.brand,
            color: productData.color,
            size: productData.size.toString()
        };
        
        if (!Array.isArray(xmlData.products.product)) {
            xmlData.products.product = [xmlData.products.product];
        }
        
        xmlData.products.product.push(newProduct);
        
        const builder = new xml2js.Builder();
        const xml = builder.buildObject(xmlData);
        await fs.promises.writeFile('products.xml', xml);
        
        return { success: true, productId: newId };
    } catch (error) {
        console.error('Error adding product:', error);
        return { success: false, error: error.message };
    }
}

// ========== AUTHENTICATION ROUTES ==========

app.post('/api/auth/register', async (req, res) => {
    try {
        const { username, email, password, role = 'customer' } = req.body;
        
        if (!username || !email || !password) {
            return res.status(400).json({ 
                success: false, 
                message: 'Please provide username, email, and password' 
            });
        }
        
        if (password.length < 6) {
            return res.status(400).json({ 
                success: false, 
                message: 'Password must be at least 6 characters' 
            });
        }
        
        const usersData = loadUsers();
        
        const existingUser = usersData.users.find(u => 
            u.email === email || u.username === username
        );
        
        if (existingUser) {
            return res.status(400).json({ 
                success: false, 
                message: 'User already exists with this email or username' 
            });
        }
        
        const hashedPassword = await bcrypt.hash(password, 10);
        
        const newUser = {
            id: usersData.users.length + 1,
            username,
            email,
            password: hashedPassword,
            role: role === 'admin' ? 'customer' : role,
            createdAt: new Date().toISOString(),
            cart: []
        };
        
        usersData.users.push(newUser);
        saveUsers(usersData);
        
        const token = jwt.sign(
            { id: newUser.id, username: newUser.username, email: newUser.email, role: newUser.role },
            JWT_SECRET,
            { expiresIn: '24h' }
        );
        
        req.session.token = token;
        req.session.user = newUser;
        
        res.json({
            success: true,
            message: 'Registration successful',
            user: {
                id: newUser.id,
                username: newUser.username,
                email: newUser.email,
                role: newUser.role
            },
            token
        });
        
    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({ success: false, message: 'Registration failed' });
    }
});

app.get('/stock/:id', async (req, res) => {
    try {
        const productId = req.params.id;
        const xmlData = await parseXMLFile('products.xml');
        const product = xmlData.products.product.find(p => p.$.id === productId);
        
        if (!product) {
            return res.status(404).json({ success: false, message: 'Product not found' });
        }
        
        res.json({
            success: true,
            stock: parseInt(product.stock) || 0,
            productName: product.name
        });
    } catch (error) {
        console.error('Error checking stock:', error);
        res.status(500).json({ success: false, message: 'Error checking stock' });
    }
});

app.post('/api/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        
        if (!email || !password) {
            return res.status(400).json({ 
                success: false, 
                message: 'Please provide email and password' 
            });
        }
        
        const usersData = loadUsers();
        const user = usersData.users.find(u => u.email === email);
        
        if (!user) {
            return res.status(400).json({ 
                success: false, 
                message: 'Invalid email or password' 
            });
        }
        
        const validPassword = await bcrypt.compare(password, user.password);
        
        if (!validPassword) {
            return res.status(400).json({ 
                success: false, 
                message: 'Invalid email or password' 
            });
        }
        
        const token = jwt.sign(
            { id: user.id, username: user.username, email: user.email, role: user.role },
            JWT_SECRET,
            { expiresIn: '24h' }
        );
        
        req.session.token = token;
        req.session.user = user;
        
        res.json({
            success: true,
            message: 'Login successful',
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                role: user.role
            },
            token
        });
        
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Login failed: ' + error.message
        });
    }
});

app.get('/api/auth/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true, message: 'Logout successful' });
});

app.get('/api/auth/me', authenticateToken, (req, res) => {
    res.json({
        success: true,
        user: req.user
    });
});

// ========== PRODUCT ROUTES ==========

app.get('/products', async (req, res) => {
    try {
        const xmlData = await parseXMLFile('products.xml');
        const products = xmlData.products.product.map(p => ({
            id: p.$.id,
            name: p.name,
            price: parseFloat(p.price),
            image: p.image,
            category: p.category,
            stock: parseInt(p.stock) || 0,
            description: p.description || 'No description available',
            brand: p.brand || 'Unknown',
            color: p.color || 'N/A',
            size: p.size || 'N/A'
        }));
        res.json({ success: true, products });
    } catch (error) {
        console.error('Error reading XML:', error);
        res.status(500).json({ success: false, message: 'Error loading products' });
    }
});

app.get('/product/:id', async (req, res) => {
    try {
        const productId = req.params.id;
        const xmlData = await parseXMLFile('products.xml');
        const product = xmlData.products.product.find(p => p.$.id === productId);
        
        if (!product) {
            return res.status(404).json({ success: false, message: 'Product not found' });
        }
        
        const formattedProduct = {
            id: product.$.id,
            name: product.name,
            price: parseFloat(product.price),
            image: product.image,
            category: product.category,
            stock: parseInt(product.stock) || 0,
            description: product.description || 'No description available',
            brand: product.brand || 'Unknown',
            color: product.color || 'N/A',
            size: product.size || 'N/A'
        };
        
        res.json({ success: true, product: formattedProduct });
    } catch (error) {
        console.error('Error:', error);
        res.status(500).json({ success: false, message: 'Error loading product' });
    }
});

app.post('/order', authenticateToken, async (req, res) => {
    try {
        const orderData = req.body;
        const userId = req.user.id;
        
        const stockUpdates = [];
        const outOfStockItems = [];
        
        for (const item of orderData.items) {
            const xmlData = await parseXMLFile('products.xml');
            const product = xmlData.products.product.find(p => p.$.id === item.id);
            
            if (product) {
                const currentStock = parseInt(product.stock) || 0;
                
                if (currentStock >= item.quantity) {
                    const newStock = currentStock - item.quantity;
                    await updateStockInXML(item.id, newStock);
                    stockUpdates.push({
                        productId: item.id,
                        productName: item.name,
                        quantity: item.quantity,
                        newStock: newStock
                    });
                } else {
                    outOfStockItems.push({
                        productId: item.id,
                        productName: item.name,
                        requested: item.quantity,
                        available: currentStock
                    });
                }
            }
        }
        
        if (outOfStockItems.length > 0) {
            return res.status(400).json({
                success: false,
                message: 'Some items are out of stock',
                outOfStock: outOfStockItems,
                stockUpdates: stockUpdates
            });
        }
        
        const usersData = loadUsers();
        const userIndex = usersData.users.findIndex(u => u.id === userId);
        
        if (userIndex !== -1) {
            if (!usersData.users[userIndex].orders) {
                usersData.users[userIndex].orders = [];
            }
            
            const order = {
                orderId: 'ORD' + Date.now(),
                items: orderData.items,
                total: orderData.total,
                date: new Date().toISOString(),
                status: 'completed'
            };
            
            usersData.users[userIndex].orders.push(order);
            saveUsers(usersData);
            
            res.json({
                success: true,
                message: 'Order placed successfully!',
                orderId: order.orderId,
                total: orderData.total,
                items: orderData.items.length,
                stockUpdates: stockUpdates
            });
        } else {
            res.status(400).json({ success: false, message: 'User not found' });
        }
        
    } catch (error) {
        console.error('Error processing order:', error);
        res.status(500).json({ success: false, message: 'Error processing order' });
    }
});

// ========== ADMIN ROUTES ==========

app.get('/api/admin/users', authenticateToken, isAdmin, (req, res) => {
    try {
        const usersData = loadUsers();
        
        const usersWithoutPasswords = usersData.users.map(user => {
            const { password, ...userWithoutPassword } = user;
            return userWithoutPassword;
        });
        
        res.json({
            success: true,
            users: usersWithoutPasswords
        });
    } catch (error) {
        console.error('Error fetching users:', error);
        res.status(500).json({ success: false, message: 'Error fetching users' });
    }
});

app.get('/api/admin/orders', authenticateToken, isAdmin, (req, res) => {
    try {
        const usersData = loadUsers();
        
        const allOrders = [];
        usersData.users.forEach(user => {
            if (user.orders && user.orders.length > 0) {
                user.orders.forEach(order => {
                    allOrders.push({
                        orderId: order.orderId,
                        userId: user.id,
                        username: user.username,
                        email: user.email,
                        items: order.items,
                        total: order.total,
                        date: order.date,
                        status: order.status
                    });
                });
            }
        });
        
        allOrders.sort((a, b) => new Date(b.date) - new Date(a.date));
        
        res.json({
            success: true,
            orders: allOrders
        });
    } catch (error) {
        console.error('Error fetching orders:', error);
        res.status(500).json({ success: false, message: 'Error fetching orders' });
    }
});

app.put('/api/admin/stock/:id', authenticateToken, isAdmin, async (req, res) => {
    try {
        const productId = req.params.id;
        const { stock } = req.body;
        
        if (typeof stock !== 'number' || stock < 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'Invalid stock value' 
            });
        }
        
        const updated = await updateStockInXML(productId, stock);
        
        if (updated) {
            res.json({
                success: true,
                message: 'Stock updated successfully',
                productId: productId,
                stock: stock
            });
        } else {
            res.status(404).json({
                success: false,
                message: 'Product not found'
            });
        }
    } catch (error) {
        console.error('Error updating stock:', error);
        res.status(500).json({ success: false, message: 'Error updating stock' });
    }
});

// Add new product (admin only)
app.post('/api/admin/products', authenticateToken, isAdmin, async (req, res) => {
    try {
        const { name, price, image, category, stock, description, brand, color, size } = req.body;
        
        // Validate required fields
        if (!name || !price || !image || !category || !stock || !description || !brand || !color || !size) {
            return res.status(400).json({
                success: false,
                message: 'All fields are required'
            });
        }
        
        const productData = {
            name,
            price: parseFloat(price),
            image,
            category,
            stock: parseInt(stock),
            description,
            brand,
            color,
            size: parseInt(size)
        };
        
        const result = await addProductToXML(productData);
        
        if (result.success) {
            res.json({
                success: true,
                message: 'Product added successfully',
                productId: result.productId
            });
        } else {
            res.status(500).json({
                success: false,
                message: 'Failed to add product: ' + result.error
            });
        }
    } catch (error) {
        console.error('Error adding product:', error);
        res.status(500).json({ success: false, message: 'Error adding product' });
    }
});

// Start the server
app.listen(port, async () => {
    console.log(`========================================`);
    console.log(`🚀 Server running at http://localhost:${port}`);
    console.log(`🔐 Auth API: http://localhost:${port}/api/auth`);
    console.log(`👑 Admin API: http://localhost:${port}/api/admin`);
    console.log(`========================================`);
    
    try {
        const usersData = loadUsers();
        const existingAdminIndex = usersData.users.findIndex(u => u.email === 'admin@stepup.com');
        const hashedPassword = await bcrypt.hash('admin123', 10);
        
        if (existingAdminIndex !== -1) {
            usersData.users[existingAdminIndex].password = hashedPassword;
            saveUsers(usersData);
            console.log('✅ Admin password updated');
        } else {
            const defaultAdmin = {
                id: usersData.users.length + 1,
                username: 'admin',
                email: 'admin@stepup.com',
                password: hashedPassword,
                role: 'admin',
                createdAt: new Date().toISOString()
            };
            
            usersData.users.push(defaultAdmin);
            saveUsers(usersData);
            console.log('✅ Default admin user created');
        }
    } catch (error) {
        console.error('❌ Error setting up admin user:', error);
    }
});