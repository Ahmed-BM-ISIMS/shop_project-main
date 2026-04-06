// Authentication Module
const Auth = (function () {

    function getCurrentUser() {
        try {
            return JSON.parse(localStorage.getItem('user')) || null;
        } catch {
            return null;
        }
    }

    function getToken() {
        return localStorage.getItem('token') || null;
    }

    function isAuthenticated() {
        return !!(localStorage.getItem('token') && localStorage.getItem('user'));
    }

    function updateAuthUI(user) {
        const authDisplay = document.getElementById('auth-display');
        const adminLink = document.getElementById('admin-link');
        if (!authDisplay) return;

        if (user) {
            const firstLetter = (user.username || 'U').charAt(0).toUpperCase();
            authDisplay.innerHTML = `
                <div class="user-info">
                    <div class="user-avatar">${firstLetter}</div>
                    <span class="user-name">Welcome, ${user.username}</span>
                    <button class="logout-btn" id="logout-btn">
                        <i class="fas fa-sign-out-alt"></i> Logout
                    </button>
                </div>
            `;
            if (adminLink) adminLink.style.display = user.role === 'admin' ? 'block' : 'none';
            document.getElementById('logout-btn').addEventListener('click', logout);
        } else {
            authDisplay.innerHTML = `
                <a href="login.html" class="auth-link">Login</a>
                <a href="signup.html" class="auth-link signup">Sign Up</a>
            `;
            if (adminLink) adminLink.style.display = 'none';
        }
    }

    async function checkAuth() {
        const token = getToken();
        const user = getCurrentUser();
        if (!token || !user) return { isAuthenticated: false };

        try {
            const response = await fetch('/api/auth/me', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (response.ok) {
                const data = await response.json();
                // Keep localStorage in sync with server data
                localStorage.setItem('user', JSON.stringify(data.user));
                return { isAuthenticated: true, user: data.user, token };
            } else {
                // Token rejected by server — clear it
                _clearStorage();
                return { isAuthenticated: false };
            }
        } catch {
            // Network error: trust local state temporarily
            return { isAuthenticated: true, user, token };
        }
    }

    async function logout() {
        try {
            const token = getToken();
            if (token) {
                await fetch('/api/auth/logout', {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
            }
        } catch { /* ignore network errors on logout */ }
        _clearStorage();
        updateAuthUI(null);
        window.location.href = 'index.html';
    }

    function _clearStorage() {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        localStorage.removeItem('shoeStoreCart');
    }

    async function init() {
        const auth = await checkAuth();
        updateAuthUI(auth.user || null);
        return auth;
    }

    return { init, checkAuth, updateAuthUI, logout, getCurrentUser, getToken, isAuthenticated };
})();

document.addEventListener('DOMContentLoaded', Auth.init);
