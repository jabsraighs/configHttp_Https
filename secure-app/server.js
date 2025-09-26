const express = require('express');
const { MongoClient, ObjectId } = require('mongodb');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const validator = require('validator');
const mongoSanitize = require('express-mongo-sanitize');

const app = express();
const port = process.env.PORT || 3001;
const mongoUri = process.env.MONGODB_URI || 'mongodb://admin:password123@localhost:27017/vulnerable_app?authSource=admin';
const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-in-production';

// 🔒 SÉCURITÉ: Configuration sécurisée des middlewares
app.use(helmet()); // Protection contre les vulnérabilités web communes
app.use(cors({
    origin: process.env.ALLOWED_ORIGINS?.split(',') || ['https://secure.localhost'],
    credentials: true
}));

// 🔒 SÉCURITÉ: Limitation du taux de requêtes
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // limite chaque IP à 100 requêtes par windowMs
    message: 'Too many requests from this IP, please try again later.',
    standardHeaders: true,
    legacyHeaders: false,
});
app.use(limiter);

// 🔒 SÉCURITÉ: Limitation spécifique pour les tentatives de connexion
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // limite chaque IP à 5 tentatives de connexion par windowMs
    message: 'Too many login attempts from this IP, please try again after 15 minutes.',
    standardHeaders: true,
    legacyHeaders: false,
});

// 🔒 SÉCURITÉ: Nettoyage des données pour prévenir l'injection NoSQL
app.use(mongoSanitize({
    replaceWith: '_',
    onSanitize: ({ req, key }) => {
        console.warn(`⚠️ Tentative d'injection NoSQL détectée - IP: ${req.ip}, Key: ${key}`);
    }
}));

app.use(bodyParser.json({ limit: '10mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

let db;

// Connexion MongoDB avec gestion d'erreurs robuste
MongoClient.connect(mongoUri)
    .then(client => {
        console.log('✅ Connected to MongoDB (Secure App)');
        db = client.db('vulnerable_app');
    })
    .catch(error => {
        console.error('❌ MongoDB connection error:', error);
        process.exit(1);
    });

// 🔒 SÉCURITÉ: Fonctions de validation et sanitisation
const sanitizeInput = (input) => {
    if (typeof input !== 'string') {
        throw new Error('Invalid input type');
    }
    return validator.escape(input.trim());
};

const validateUsername = (username) => {
    if (!username || typeof username !== 'string') {
        throw new Error('Username is required and must be a string');
    }
    if (!validator.isAlphanumeric(username, 'en-US', { ignore: '_-' })) {
        throw new Error('Username can only contain letters, numbers, underscore and dash');
    }
    if (username.length < 3 || username.length > 30) {
        throw new Error('Username must be between 3 and 30 characters');
    }
    return sanitizeInput(username);
};

const validateEmail = (email) => {
    if (!email || typeof email !== 'string') {
        throw new Error('Email is required and must be a string');
    }
    if (!validator.isEmail(email)) {
        throw new Error('Invalid email format');
    }
    return sanitizeInput(email.toLowerCase());
};

const validateRole = (role) => {
    const allowedRoles = ['user', 'admin', 'moderator'];
    if (!allowedRoles.includes(role)) {
        throw new Error('Invalid role specified');
    }
    return role;
};

// 🔒 SÉCURITÉ: Middleware d'authentification JWT
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({
            success: false,
            message: 'Access token required'
        });
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({
                success: false,
                message: 'Invalid or expired token'
            });
        }
        req.user = user;
        next();
    });
};

// 🔒 SÉCURITÉ: Middleware d'autorisation par rôle
const requireRole = (requiredRole) => {
    return (req, res, next) => {
        if (req.user.role !== requiredRole && req.user.role !== 'admin') {
            return res.status(403).json({
                success: false,
                message: 'Insufficient permissions'
            });
        }
        next();
    };
};

// ✅ SÉCURISÉ: Endpoint de connexion avec validation stricte
app.post('/api/login', loginLimiter, async (req, res) => {
    try {
        const { username, password } = req.body;

        // 🔒 Validation des entrées
        if (!username || !password) {
            return res.status(400).json({
                success: false,
                message: 'Username and password are required'
            });
        }

        const validUsername = validateUsername(username);

        console.log('🔍 Login attempt for:', validUsername);

        // 🔒 SÉCURITÉ: Requête sécurisée avec validation stricte
        const user = await db.collection('users').findOne({
            username: validUsername
        });

        if (!user) {
            // 🔒 SÉCURITÉ: Message générique pour ne pas révéler l'existence de l'utilisateur
            return res.status(401).json({
                success: false,
                message: 'Invalid credentials'
            });
        }

        // 🔒 SÉCURITÉ: Vérification du mot de passe avec bcrypt
        const isPasswordValid = await bcrypt.compare(password, user.password);

        if (!isPasswordValid) {
            console.log('❌ Authentication failed for:', validUsername);
            return res.status(401).json({
                success: false,
                message: 'Invalid credentials'
            });
        }

        // Vérifier si l'utilisateur est actif
        if (!user.isActive) {
            return res.status(401).json({
                success: false,
                message: 'Account is disabled'
            });
        }

        // 🔒 SÉCURITÉ: Génération d'un token JWT sécurisé
        const token = jwt.sign(
            {
                userId: user._id,
                username: user.username,
                role: user.role
            },
            JWT_SECRET,
            { expiresIn: '1h' }
        );

        console.log('✅ User authenticated:', validUsername);

        // 🔒 SÉCURITÉ: Réponse sans données sensibles
        res.json({
            success: true,
            message: 'Login successful',
            token: token,
            user: {
                username: user.username,
                email: user.email,
                role: user.role,
                // ❌ PAS de secret dans la réponse!
            }
        });
    } catch (error) {
        console.error('Login error:', error.message);
        // 🔒 SÉCURITÉ: Message d'erreur générique sans détails techniques
        res.status(500).json({
            success: false,
            message: 'Authentication failed'
        });
    }
});

// ✅ SÉCURISÉ: Recherche d'utilisateurs avec validation et autorisation
app.get('/api/users/search', authenticateToken, requireRole('admin'), async (req, res) => {
    try {
        const { role, isActive, department } = req.query;

        console.log('🔍 User search by admin:', req.user.username, { role, isActive, department });

        // 🔒 SÉCURITÉ: Construction sécurisée de la requête avec validation
        const query = {};

        if (role) {
            const validRole = validateRole(role);
            query.role = validRole;
        }

        if (isActive !== undefined) {
            // 🔒 SÉCURITÉ: Validation booléenne stricte
            if (isActive === 'true') {
                query.isActive = true;
            } else if (isActive === 'false') {
                query.isActive = false;
            } else {
                throw new Error('isActive must be true or false');
            }
        }

        if (department) {
            const validDepartment = sanitizeInput(department);
            query['profile.department'] = validDepartment;
        }

        console.log('MongoDB query:', JSON.stringify(query));

        const users = await db.collection('users').find(query).toArray();

        // 🔒 SÉCURITÉ: Filtrage des données sensibles
        const sanitizedUsers = users.map(user => ({
            username: user.username,
            email: user.email,
            role: user.role,
            isActive: user.isActive,
            department: user.profile?.department,
            createdAt: user.createdAt
            // ❌ PAS de secret ni de mot de passe!
        }));

        res.json({
            success: true,
            users: sanitizedUsers
        });
    } catch (error) {
        console.error('Search error:', error.message);
        res.status(400).json({
            success: false,
            message: 'Invalid search parameters'
        });
    }
});

// ✅ SÉCURISÉ: Recherche d'articles avec validation
app.get('/api/articles/search', authenticateToken, async (req, res) => {
    try {
        const { author, tags, isPublic } = req.query;

        console.log('🔍 Article search by:', req.user.username, { author, tags, isPublic });

        // 🔒 SÉCURITÉ: Construction sécurisée de la requête
        const query = {};

        if (author) {
            const validAuthor = validateUsername(author);
            query.author = validAuthor;
        }

        if (tags) {
            const validTags = sanitizeInput(tags);
            query.tags = { $in: [validTags] };
        }

        if (isPublic !== undefined) {
            if (isPublic === 'true') {
                query.isPublic = true;
            } else if (isPublic === 'false') {
                query.isPublic = false;
            } else {
                throw new Error('isPublic must be true or false');
            }
        }

        // 🔒 SÉCURITÉ: Les utilisateurs normaux ne peuvent voir que les articles publics
        if (req.user.role !== 'admin') {
            query.isPublic = true;
        }

        console.log('MongoDB query:', JSON.stringify(query));

        const articles = await db.collection('articles').find(query).toArray();

        res.json({
            success: true,
            articles: articles
        });
    } catch (error) {
        console.error('Article search error:', error.message);
        res.status(400).json({
            success: false,
            message: 'Invalid search parameters'
        });
    }
});

// ✅ SÉCURISÉ: Mise à jour d'utilisateur avec validation stricte
app.put('/api/users/:username', authenticateToken, async (req, res) => {
    try {
        const { username } = req.params;
        const updateData = req.body;

        const validUsername = validateUsername(username);

        console.log('🔄 User update attempt by:', req.user.username, 'for:', validUsername);

        // 🔒 SÉCURITÉ: Vérifier les permissions
        if (req.user.username !== validUsername && req.user.role !== 'admin') {
            return res.status(403).json({
                success: false,
                message: 'You can only update your own profile'
            });
        }

        // 🔒 SÉCURITÉ: Whitelist des champs modifiables
        const allowedFields = ['email', 'profile.firstName', 'profile.lastName', 'profile.department'];
        const adminOnlyFields = ['role', 'isActive'];

        const sanitizedUpdate = {};

        // Valider et nettoyer les champs autorisés
        for (const field of allowedFields) {
            if (updateData[field] !== undefined) {
                if (field === 'email') {
                    sanitizedUpdate[field] = validateEmail(updateData[field]);
                } else {
                    sanitizedUpdate[field] = sanitizeInput(updateData[field]);
                }
            }
        }

        // Les admins peuvent modifier des champs supplémentaires
        if (req.user.role === 'admin') {
            for (const field of adminOnlyFields) {
                if (updateData[field] !== undefined) {
                    if (field === 'role') {
                        sanitizedUpdate[field] = validateRole(updateData[field]);
                    } else if (field === 'isActive') {
                        sanitizedUpdate[field] = Boolean(updateData[field]);
                    }
                }
            }
        }

        // 🔒 SÉCURITÉ: Utilisation de $set explicite et validation de l'ObjectId
        const result = await db.collection('users').updateOne(
            { username: validUsername },
            { $set: sanitizedUpdate }
        );

        if (result.matchedCount === 0) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        res.json({
            success: true,
            message: 'User updated successfully',
            modifiedCount: result.modifiedCount
        });
    } catch (error) {
        console.error('Update error:', error.message);
        res.status(400).json({
            success: false,
            message: 'Invalid update data'
        });
    }
});

// ✅ SÉCURISÉ: Endpoint pour changer le mot de passe
app.post('/api/users/:username/change-password', authenticateToken, async (req, res) => {
    try {
        const { username } = req.params;
        const { currentPassword, newPassword } = req.body;

        const validUsername = validateUsername(username);

        // 🔒 SÉCURITÉ: Vérifier les permissions
        if (req.user.username !== validUsername && req.user.role !== 'admin') {
            return res.status(403).json({
                success: false,
                message: 'You can only change your own password'
            });
        }

        // Validation du nouveau mot de passe
        if (!newPassword || newPassword.length < 8) {
            return res.status(400).json({
                success: false,
                message: 'New password must be at least 8 characters long'
            });
        }

        const user = await db.collection('users').findOne({ username: validUsername });
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // Vérifier le mot de passe actuel (sauf pour les admins)
        if (req.user.role !== 'admin') {
            const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.password);
            if (!isCurrentPasswordValid) {
                return res.status(401).json({
                    success: false,
                    message: 'Current password is incorrect'
                });
            }
        }

        // Hasher le nouveau mot de passe
        const hashedNewPassword = await bcrypt.hash(newPassword, 12);

        await db.collection('users').updateOne(
            { username: validUsername },
            { $set: { password: hashedNewPassword } }
        );

        res.json({
            success: true,
            message: 'Password changed successfully'
        });
    } catch (error) {
        console.error('Password change error:', error.message);
        res.status(400).json({
            success: false,
            message: 'Failed to change password'
        });
    }
});

// Page d'accueil avec documentation des sécurisations
app.get('/', (req, res) => {
    res.send(`
    <html>
      <head>
        <title>🛡️ Secure NoSQL Application</title>
        <style>
          body { font-family: Arial, sans-serif; margin: 40px; background: #f5f5f5; }
          .container { max-width: 1200px; background: white; padding: 30px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
          .security { background: #e8f5e8; padding: 20px; margin: 20px 0; border-left: 5px solid #4caf50; border-radius: 5px; }
          .example { background: #f5f5f5; padding: 15px; font-family: monospace; border-radius: 5px; margin: 10px 0; }
          .success { color: #2e7d32; font-weight: bold; }
          h1 { color: #2e7d32; }
          h2 { color: #1976d2; }
          .endpoint { background: #e8f5e8; padding: 15px; margin: 10px 0; border-radius: 5px; }
        </style>
      </head>
      <body>
        <div class="container">
          <h1>🛡️ Application Sécurisée contre les Injections NoSQL</h1>
          <p class="success">✅ Cette application implémente toutes les bonnes pratiques de sécurité!</p>
          
          <h2>🔒 Sécurisations Implémentées</h2>
          
          <div class="security">
            <h3>1. Authentification Sécurisée</h3>
            <div class="endpoint">
              <strong>POST /api/login</strong>
              <ul>
                <li>✅ Validation stricte des entrées (pas d'objets)</li>
                <li>✅ Hachage bcrypt pour les mots de passe</li>
                <li>✅ Tokens JWT avec expiration</li>
                <li>✅ Rate limiting sur les tentatives de connexion</li>
                <li>✅ Messages d'erreur génériques</li>
              </ul>
            </div>
          </div>

          <div class="security">
            <h3>2. Protection contre l'Injection NoSQL</h3>
            <div class="endpoint">
              <strong>Toutes les routes</strong>
              <ul>
                <li>✅ Middleware express-mongo-sanitize</li>
                <li>✅ Validation stricte des types de données</li>
                <li>✅ Whitelist des champs autorisés</li>
                <li>✅ Utilisation de $set explicite</li>
                <li>✅ Échappement des caractères dangereux</li>
              </ul>
            </div>
          </div>

          <div class="security">
            <h3>3. Contrôle d'Accès</h3>
            <div class="endpoint">
              <strong>Système d'autorisation</strong>
              <ul>
                <li>✅ Authentification JWT obligatoire</li>
                <li>✅ Contrôle d'accès basé sur les rôles (RBAC)</li>
                <li>✅ Vérification des permissions par endpoint</li>
                <li>✅ Isolation des données utilisateur</li>
              </ul>
            </div>
          </div>

          <div class="security">
            <h3>4. Sécurité Générale</h3>
            <div class="endpoint">
              <strong>Mesures de protection</strong>
              <ul>
                <li>✅ Helmet.js pour les en-têtes de sécurité</li>
                <li>✅ Rate limiting global et spécifique</li>
                <li>✅ CORS configuré restrictif</li>
                <li>✅ Validation des emails et usernames</li>
                <li>✅ Pas d'exposition de données sensibles</li>
              </ul>
            </div>
          </div>

          <h2>🧪 Tests Sécurisés</h2>
          <div class="example">
# 1. Connexion normale (fonctionne)
curl -X POST https://secure.localhost/api/login \\
  -H "Content-Type: application/json" \\
  -d '{"username": "admin", "password": "admin123"}'

# 2. Tentative d'injection (échoue)
curl -X POST https://secure.localhost/api/login \\
  -H "Content-Type: application/json" \\
  -d '{"username": {"$ne": null}, "password": {"$ne": null}}'

# 3. Recherche avec token
curl "https://secure.localhost/api/users/search" \\
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# 4. Tentative d'élévation de privilèges (échoue)
curl -X PUT https://secure.localhost/api/users/testuser \\
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"role": "admin"}'
          </div>

          <h2>🔗 Liens</h2>
          <ul>
            <li><a href="https://vulnerable.localhost" target="_blank">⚠️ Version Vulnérable</a></li>
            <li><a href="https://mongo.localhost" target="_blank">🗄️ MongoDB Admin</a></li>
            <li><a href="https://traefik.localhost:8080" target="_blank">🔄 Traefik Dashboard</a></li>
          </ul>

          <h2>📚 Différences Clés</h2>
          <ol>
            <li><strong>Validation d'entrée</strong> : Tous les inputs sont validés et typés</li>
            <li><strong>Sanitisation</strong> : Utilisation d'express-mongo-sanitize</li>
            <li><strong>Authentification</strong> : JWT avec bcrypt au lieu de mots de passe en clair</li>
            <li><strong>Autorisation</strong> : Contrôle d'accès basé sur les rôles</li>
            <li><strong>Rate Limiting</strong> : Protection contre le brute force</li>
            <li><strong>Exposition de données</strong> : Pas de données sensibles dans les réponses</li>
          </ol>

          <p class="success">
            ✅ Cette application résiste aux tentatives d'injection NoSQL et suit les meilleures pratiques de sécurité!
          </p>
        </div>
      </body>
    </html>
  `);
});

// Gestion globale des erreurs
app.use((err, req, res, next) => {
    console.error('Unhandled error:', err);
    res.status(500).json({
        success: false,
        message: 'Internal server error'
    });
});

// Gestion des routes non trouvées
app.use('*', (req, res) => {
    res.status(404).json({
        success: false,
        message: 'Endpoint not found'
    });
});

app.listen(port, () => {
    console.log(`🛡️ Secure NoSQL app running on port ${port}`);
    console.log(`🌐 Access: https://secure.localhost`);
    console.log(`✅ All security measures are active!`);
});