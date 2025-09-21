// Initialisation de la base de données MongoDB
db = db.getSiblingDB('vulnerable_app');

// Création de la collection users avec des données de test
db.users.insertMany([
    {
        username: 'admin',
        email: 'admin@example.com',
        password: '$2b$10$8K1p/a0dCN2cGaRlTG4XCe4/Bh/2Mq9YHh/4YXZ.NWkGpIHKjVx.O', // password: admin123
        role: 'admin',
        isActive: true,
        createdAt: new Date(),
        profile: {
            firstName: 'Administrator',
            lastName: 'System',
            department: 'IT'
        }
    },
    {
        username: 'john_doe',
        email: 'john@example.com',
        password: '$2b$10$8K1p/a0dCN2cGaRlTG4XCe4/Bh/2Mq9YHh/4YXZ.NWkGpIHKjVx.O', // password: user123
        role: 'user',
        isActive: true,
        createdAt: new Date(),
        profile: {
            firstName: 'John',
            lastName: 'Doe',
            department: 'Sales'
        }
    },
    {
        username: 'jane_smith',
        email: 'jane@example.com',
        password: '$2b$10$8K1p/a0dCN2cGaRlTG4XCe4/Bh/2Mq9YHh/4YXZ.NWkGpIHKjVx.O', // password: user123
        role: 'user',
        isActive: true,
        createdAt: new Date(),
        profile: {
            firstName: 'Jane',
            lastName: 'Smith',
            department: 'Marketing'
        }
    },
    {
        username: 'test_user',
        email: 'test@example.com',
        password: '$2b$10$8K1p/a0dCN2cGaRlTG4XCe4/Bh/2Mq9YHh/4YXZ.NWkGpIHKjVx.O', // password: test123
        role: 'user',
        isActive: false,
        createdAt: new Date(),
        profile: {
            firstName: 'Test',
            lastName: 'User',
            department: 'Testing'
        }
    }
]);

// Création des index pour améliorer les performances
db.users.createIndex({ "username": 1 }, { unique: true });
db.users.createIndex({ "email": 1 }, { unique: true });
db.users.createIndex({ "role": 1 });
db.users.createIndex({ "isActive": 1 });

print('Database initialized with sample data');
print('Users created:');
print('- admin / admin123 (admin role)');
print('- john_doe / user123 (user role)');
print('- jane_smith / user123 (user role)');
print('- test_user / test123 (inactive user role)');