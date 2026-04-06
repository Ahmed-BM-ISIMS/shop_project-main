require('dotenv').config();
const express = require('express');
const fs = require('fs');
const xml2js = require('xml2js');
const path = require('path');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const app = express();
const port = process.env.PORT || 3000;

// Secrets from environment — never hardcoded
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
    console.error('FATAL: JWT_SECRET is not set in .env');
    process.exit(1);
}

// ─── Simple in-memory rate limiter ───────────────────────────────────────────
const rateLimitStore = new Map();
function rateLimit(maxRequests, windowMs) {
    return (req, res, next) => {
        const key = req.ip + req.path;
        const now = Date.now();
        const record = rateLimitStore.get(key) || { count: 0, resetAt: now + windowMs };

        if (now > record.resetAt) {
            record.count = 0;
            record.resetAt = now + windowMs;
        }

        record.count++;
        rateLimitStore.set(key, record);

        if (record.count > maxRequests) {
            return res.status(429).json({
                success: false,
                message: 'Too many requests. Please wait a moment and try again.'
            });
        }
        next();
    };
}

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.static('public'));

// ─── Auth helpers ─────────────────────────────────────────────────────────────
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ success: false, message: 'Access denied. No token provided.' });
    }

    try {
        req.user = jwt.verify(token, JWT_SECRET);
        next();
    } catch (error) {
        return res.status(401).json({ success: false, message: 'Invalid or expired token.' });
    }
};

const isAdmin = (req, res, next) => {
    if (req.user && req.user.role === 'admin') {
        return next();
    }
    return res.status(403).json({ success: false, message: 'Admin access required.' });
};

// ─── Input sanitisation ───────────────────────────────────────────────────────
function sanitizeString(str) {
    if (typeof str !== 'string') return '';
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .trim();
}

function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// ─── Async user store ─────────────────────────────────────────────────────────
const USERS_FILE = path.join(__dirname, 'users.json');

async function loadUsers() {
    try {
        const data = await fs.promises.readFile(USERS_FILE, 'utf-8');
        return JSON.parse(data);
    } catch {
        const defaultUsers = { users: [] };
        await fs.promises.writeFile(USERS_FILE, JSON.stringify(defaultUsers, null, 2));
        return defaultUsers;
    }
}

async function saveUsers(usersData) {
    await fs.promises.writeFile(USERS_FILE, JSON.stringify(usersData, null, 2));
}

// ─── Async XML helpers ────────────────────────────────────────────────────────
const PRODUCTS_FILE = path.join(__dirname, 'products.xml');

async function parseXMLFile(filePath) {
    const data = await fs.promises.readFile(filePath, 'utf-8');
    const parser = new xml2js.Parser({ explicitArray: false });
    return new Promise((resolve, reject) => {
        parser.parseString(data, (err, result) => {
            if (err) reject(err);
            else resolve(result);
        });
    });
}

async function updateStockInXML(productId, newStock) {
    const xmlData = await parseXMLFile(PRODUCTS_FILE);
    const products = ensureArray(xmlData.products.product);
    const product = products.find(p => p.$.id === productId);
    if (!product) return false;
    product.stock = newStock.toString();
    xmlData.products.product = products;
    const builder = new xml2js.Builder();
    await fs.promises.writeFile(PRODUCTS_FILE, builder.buildObject(xmlData));
    return true;
}

async function addProductToXML(productData) {
    const xmlData = await parseXMLFile(PRODUCTS_FILE);
    const products = ensureArray(xmlData.products.product);
    const maxId = Math.max(...products.map(p => parseInt(p.$.id) || 0));
    const newId = (maxId + 1).toString();

    products.push({
        $: { id: newId },
        name: sanitizeString(productData.name),
        price: parseFloat(productData.price).toString(),
        image: sanitizeString(productData.image),
        category: sanitizeString(productData.category),
        stock: parseInt(productData.stock).toString(),
        description: sanitizeString(productData.description),
        brand: sanitizeString(productData.brand),
        color: sanitizeString(productData.color),
        size: parseInt(productData.size).toString()
    });

    xmlData.products.product = products;
    const builder = new xml2js.Builder();
    await fs.promises.writeFile(PRODUCTS_FILE, builder.buildObject(xmlData));
    return { success: true, productId: newId };
}

function ensureArray(val) {
    if (!val) return [];
    return Array.isArray(val) ? val : [val];
}

function formatProduct(p) {
    return {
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
    };
}

// ─── Auth routes ──────────────────────────────────────────────────────────────
app.post('/api/auth/register', rateLimit(10, 15 * 60 * 1000), async (req, res) => {
    try {
        const { username, email, password } = req.body;

        if (!username || !email || !password) {
            return res.status(400).json({ success: false, message: 'Please provide username, email, and password.' });
        }
        if (!isValidEmail(email)) {
            return res.status(400).json({ success: false, message: 'Invalid email address.' });
        }
        if (password.length < 6) {
            return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
        }
        if (username.length < 3 || username.length > 30) {
            return res.status(400).json({ success: false, message: 'Username must be 3–30 characters.' });
        }

        const usersData = await loadUsers();
        const existing = usersData.users.find(u =>
            u.email.toLowerCase() === email.toLowerCase() || u.username.toLowerCase() === username.toLowerCase()
        );
        if (existing) {
            return res.status(400).json({ success: false, message: 'User already exists with this email or username.' });
        }

        const hashedPassword = await bcrypt.hash(password, 12);
        const newUser = {
            id: Date.now(),
            username: sanitizeString(username),
            email: email.toLowerCase().trim(),
            password: hashedPassword,
            role: 'customer',
            createdAt: new Date().toISOString(),
            orders: []
        };

        usersData.users.push(newUser);
        await saveUsers(usersData);

        const token = jwt.sign(
            { id: newUser.id, username: newUser.username, email: newUser.email, role: newUser.role },
            JWT_SECRET,
            { expiresIn: '24h' }
        );

        res.status(201).json({
            success: true,
            message: 'Registration successful!',
            user: { id: newUser.id, username: newUser.username, email: newUser.email, role: newUser.role },
            token
        });
    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({ success: false, message: 'Registration failed. Please try again.' });
    }
});

app.post('/api/auth/login', rateLimit(20, 15 * 60 * 1000), async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ success: false, message: 'Please provide email and password.' });
        }

        const usersData = await loadUsers();
        const user = usersData.users.find(u => u.email.toLowerCase() === email.toLowerCase().trim());

        // Same message for invalid email or password (prevents user enumeration)
        if (!user) {
            return res.status(401).json({ success: false, message: 'Invalid email or password.' });
        }

        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) {
            return res.status(401).json({ success: false, message: 'Invalid email or password.' });
        }

        const token = jwt.sign(
            { id: user.id, username: user.username, email: user.email, role: user.role },
            JWT_SECRET,
            { expiresIn: '24h' }
        );

        res.json({
            success: true,
            message: 'Login successful!',
            user: { id: user.id, username: user.username, email: user.email, role: user.role },
            token
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ success: false, message: 'Login failed. Please try again.' });
    }
});

app.get('/api/auth/logout', (req, res) => {
    res.json({ success: true, message: 'Logout successful.' });
});

app.get('/api/auth/me', authenticateToken, (req, res) => {
    res.json({ success: true, user: req.user });
});

// ─── Product routes ───────────────────────────────────────────────────────────
app.get('/products', async (req, res) => {
    try {
        const xmlData = await parseXMLFile(PRODUCTS_FILE);
        const products = ensureArray(xmlData.products.product).map(formatProduct);
        res.json({ success: true, products });
    } catch (error) {
        console.error('Error reading products:', error);
        res.status(500).json({ success: false, message: 'Error loading products.' });
    }
});

app.get('/product/:id', async (req, res) => {
    try {
        const productId = req.params.id;
        const xmlData = await parseXMLFile(PRODUCTS_FILE);
        const product = ensureArray(xmlData.products.product).find(p => p.$.id === productId);
        if (!product) return res.status(404).json({ success: false, message: 'Product not found.' });
        res.json({ success: true, product: formatProduct(product) });
    } catch (error) {
        console.error('Error loading product:', error);
        res.status(500).json({ success: false, message: 'Error loading product.' });
    }
});

app.get('/stock/:id', async (req, res) => {
    try {
        const productId = req.params.id;
        const xmlData = await parseXMLFile(PRODUCTS_FILE);
        const product = ensureArray(xmlData.products.product).find(p => p.$.id === productId);
        if (!product) return res.status(404).json({ success: false, message: 'Product not found.' });
        res.json({ success: true, stock: parseInt(product.stock) || 0, productName: product.name });
    } catch (error) {
        console.error('Error checking stock:', error);
        res.status(500).json({ success: false, message: 'Error checking stock.' });
    }
});

// ─── Order route ──────────────────────────────────────────────────────────────
app.post('/order', authenticateToken, async (req, res) => {
    try {
        const { items, total } = req.body;
        if (!Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ success: false, message: 'No items in order.' });
        }

        const outOfStockItems = [];
        const stockUpdates = [];

        // Check all stock first before making any changes
        const xmlData = await parseXMLFile(PRODUCTS_FILE);
        const allProducts = ensureArray(xmlData.products.product);

        for (const item of items) {
            const product = allProducts.find(p => p.$.id === String(item.id));
            if (!product) {
                outOfStockItems.push({ productId: item.id, productName: item.name, requested: item.quantity, available: 0 });
                continue;
            }
            const currentStock = parseInt(product.stock) || 0;
            if (currentStock < item.quantity) {
                outOfStockItems.push({ productId: item.id, productName: item.name, requested: item.quantity, available: currentStock });
            }
        }

        if (outOfStockItems.length > 0) {
            return res.status(400).json({ success: false, message: 'Some items are out of stock.', outOfStock: outOfStockItems });
        }

        // All stock OK — deduct
        for (const item of items) {
            const product = allProducts.find(p => p.$.id === String(item.id));
            const newStock = parseInt(product.stock) - item.quantity;
            product.stock = newStock.toString();
            stockUpdates.push({ productId: item.id, productName: item.name, quantity: item.quantity, newStock });
        }

        // Write once
        const builder = new xml2js.Builder();
        xmlData.products.product = allProducts;
        await fs.promises.writeFile(PRODUCTS_FILE, builder.buildObject(xmlData));

        // Save order to user
        const usersData = await loadUsers();
        const userIndex = usersData.users.findIndex(u => u.id === req.user.id);
        if (userIndex !== -1) {
            if (!usersData.users[userIndex].orders) usersData.users[userIndex].orders = [];
            const order = {
                orderId: 'ORD' + Date.now(),
                items,
                total: parseFloat(total) || 0,
                date: new Date().toISOString(),
                status: 'completed'
            };
            usersData.users[userIndex].orders.push(order);
            await saveUsers(usersData);
            return res.json({ success: true, message: 'Order placed successfully!', orderId: order.orderId, total: order.total, stockUpdates });
        }

        res.status(400).json({ success: false, message: 'User not found.' });
    } catch (error) {
        console.error('Order error:', error);
        res.status(500).json({ success: false, message: 'Error processing order.' });
    }
});

// ─── Admin routes ─────────────────────────────────────────────────────────────
app.get('/api/admin/users', authenticateToken, isAdmin, async (req, res) => {
    try {
        const usersData = await loadUsers();
        const safe = usersData.users.map(({ password, ...u }) => u);
        res.json({ success: true, users: safe });
    } catch (error) {
        console.error('Error fetching users:', error);
        res.status(500).json({ success: false, message: 'Error fetching users.' });
    }
});

app.get('/api/admin/orders', authenticateToken, isAdmin, async (req, res) => {
    try {
        const usersData = await loadUsers();
        const allOrders = [];
        for (const user of usersData.users) {
            if (user.orders && user.orders.length > 0) {
                for (const order of user.orders) {
                    allOrders.push({ ...order, userId: user.id, username: user.username, email: user.email });
                }
            }
        }
        allOrders.sort((a, b) => new Date(b.date) - new Date(a.date));
        res.json({ success: true, orders: allOrders });
    } catch (error) {
        console.error('Error fetching orders:', error);
        res.status(500).json({ success: false, message: 'Error fetching orders.' });
    }
});

app.put('/api/admin/stock/:id', authenticateToken, isAdmin, async (req, res) => {
    try {
        const productId = req.params.id;
        const { stock } = req.body;
        if (typeof stock !== 'number' || stock < 0 || !Number.isInteger(stock)) {
            return res.status(400).json({ success: false, message: 'Stock must be a non-negative integer.' });
        }
        const updated = await updateStockInXML(productId, stock);
        if (!updated) return res.status(404).json({ success: false, message: 'Product not found.' });
        res.json({ success: true, message: 'Stock updated.', productId, stock });
    } catch (error) {
        console.error('Error updating stock:', error);
        res.status(500).json({ success: false, message: 'Error updating stock.' });
    }
});

app.post('/api/admin/products', authenticateToken, isAdmin, async (req, res) => {
    try {
        const { name, price, image, category, stock, description, brand, color, size } = req.body;
        if (!name || !price || !image || !category || stock === undefined || !description || !brand || !color || !size) {
            return res.status(400).json({ success: false, message: 'All fields are required.' });
        }
        if (isNaN(parseFloat(price)) || parseFloat(price) <= 0) {
            return res.status(400).json({ success: false, message: 'Invalid price.' });
        }
        if (isNaN(parseInt(stock)) || parseInt(stock) < 0) {
            return res.status(400).json({ success: false, message: 'Invalid stock value.' });
        }
        const result = await addProductToXML({ name, price, image, category, stock, description, brand, color, size });
        res.status(201).json({ success: true, message: 'Product added.', productId: result.productId });
    } catch (error) {
        console.error('Error adding product:', error);
        res.status(500).json({ success: false, message: 'Error adding product.' });
    }
});

// ─── Global error handler ─────────────────────────────────────────────────────
app.use((err, req, res, next) => {
    console.error('Unhandled error:', err);
    res.status(500).json({ success: false, message: 'An unexpected error occurred.' });
});

// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(port, async () => {
    console.log(`✅ Server running at http://localhost:${port}`);

    try {
        const usersData = await loadUsers();
        const existingAdmin = usersData.users.find(u => u.email === 'admin@stepup.com');
        if (!existingAdmin) {
            const hashedPassword = await bcrypt.hash('admin123', 12);
            usersData.users.push({
                id: Date.now(),
                username: 'admin',
                email: 'admin@stepup.com',
                password: hashedPassword,
                role: 'admin',
                createdAt: new Date().toISOString(),
                orders: []
            });
            await saveUsers(usersData);
            console.log('✅ Default admin created (admin@stepup.com / admin123)');
        }
    } catch (error) {
        console.error('❌ Error setting up admin:', error);
    }
});
