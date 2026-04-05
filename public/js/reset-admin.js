// Reset Admin Password Script
// Run this with: node reset-admin.js

const bcrypt = require('bcrypt');
const fs = require('fs');

async function resetAdminPassword() {
    try {
        console.log('🔧 Resetting admin password...\n');
        
        // Load users.json
        const usersData = JSON.parse(fs.readFileSync('users.json', 'utf-8'));
        
        // Find admin user
        const adminIndex = usersData.users.findIndex(u => u.email === 'admin@stepup.com');
        
        if (adminIndex === -1) {
            console.log('❌ Admin user not found. Creating new admin user...\n');
            
            // Create new admin
            const hashedPassword = await bcrypt.hash('admin123', 10);
            const newAdmin = {
                id: usersData.users.length + 1,
                username: 'admin',
                email: 'admin@stepup.com',
                password: hashedPassword,
                role: 'admin',
                createdAt: new Date().toISOString()
            };
            
            usersData.users.push(newAdmin);
            fs.writeFileSync('users.json', JSON.stringify(usersData, null, 2));
            
            console.log('✅ New admin user created!');
        } else {
            // Update existing admin password
            const hashedPassword = await bcrypt.hash('admin123', 10);
            usersData.users[adminIndex].password = hashedPassword;
            
            fs.writeFileSync('users.json', JSON.stringify(usersData, null, 2));
            
            console.log('✅ Admin password reset successfully!');
        }
        
        console.log('\n📧 Email: admin@stepup.com');
        console.log('🔑 Password: admin123\n');
        console.log('You can now login with these credentials.');
        
    } catch (error) {
        console.error('❌ Error resetting admin password:', error);
    }
}

resetAdminPassword();