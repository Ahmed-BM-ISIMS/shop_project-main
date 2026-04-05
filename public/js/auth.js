// Authentication Module
const Auth = (function() {
    
    // Check authentication status
    async function checkAuth() {
        const token = localStorage.getItem('token');
        const user = JSON.parse(localStorage.getItem('user') || 'null');
        
        if (!token || !user) {
            return { isAuthenticated: false };
        }
        
        try {
            // Verify token with server
            const response = await fetch('/api/auth/me', {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });
            
            if (response.ok) {
                const data = await response.json();
                return { 
                    isAuthenticated: true, 
                    user: data.user,
                    token: token 
                };
            } else {
                // Token invalid, clear localStorage
                logout();
                return { isAuthenticated: false };
            }
        } catch (error) {
            console.error('Auth check error:', error);
            return { isAuthenticated: false };
        }
    }
    
    // Update UI based on auth status
    function updateAuthUI(user) {
        const authDisplay = document.getElementById('auth-display');
        const adminLink = document.getElementById('admin-link');
        
        if (!authDisplay) return;
        
        if (user) {
            // User is logged in
            const firstLetter = user.username.charAt(0).toUpperCase();
            
            authDisplay.innerHTML = `
                <div class="user-info">
                    <div class="user-avatar">${firstLetter}</div>
                    <span class="user-name">Welcome, ${user.username}</span>
                    <button class="logout-btn" id="logout-btn">
                        <i class="fas fa-sign-out-alt"></i> Logout
                    </button>
                </div>
            `;
            
            // Show admin link if user is admin
            if (adminLink && user.role === 'admin') {
                adminLink.style.display = 'block';
            }
            
            // Add logout event listener
            const logoutBtn = document.getElementById('logout-btn');
            if (logoutBtn) {
                logoutBtn.addEventListener('click', logout);
            }
        } else {
            // User is not logged in
            authDisplay.innerHTML = `
                <a href="login.html" class="auth-link">Login</a>
                <a href="signup.html" class="auth-link signup">Sign Up</a>
            `;
            
            // Hide admin link
            if (adminLink) {
                adminLink.style.display = 'none';
            }
        }
    }
    
    // Logout function
    async function logout() {
        try {
            await fetch('/api/auth/logout', {
                method: 'GET'
            });
        } catch (error) {
            console.error('Logout error:', error);
        }
        
        // Clear localStorage
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        
        // Update UI
        updateAuthUI(null);
        
        // Redirect to home page
        window.location.href = 'index.html';
    }
    
    // Get current user
    function getCurrentUser() {
        const user = localStorage.getItem('user');
        return user ? JSON.parse(user) : null;
    }
    
    // Get auth token
    function getToken() {
        return localStorage.getItem('token');
    }
    
    // Check if user is authenticated
    function isAuthenticated() {
        return !!localStorage.getItem('token') && !!localStorage.getItem('user');
    }
    
    // Initialize auth
    async function init() {
        const auth = await checkAuth();
        updateAuthUI(auth.user);
        return auth;
    }
    
    return {
        init,
        checkAuth,
        updateAuthUI,
        logout,
        getCurrentUser,
        getToken,
        isAuthenticated
    };
})();

// Initialize auth when page loads
document.addEventListener('DOMContentLoaded', Auth.init);