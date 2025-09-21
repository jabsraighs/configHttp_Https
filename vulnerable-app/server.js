const express = require('express');
const { MongoClient } = require('mongodb');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');

const app = express();
const port = process.env.PORT || 3000;
const mongoUri = process.env.MONGODB_URI || 'mongodb://admin:password123@localhost:27017/vulnerable_app?authSource=admin';

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

let db;

// Connexion MongoDB
MongoClient.connect(mongoUri)
    .then(client => {
        console.log('✅ Connected to MongoDB');
        db = client.db('vulnerable_app');
    })
    .catch(error => {
        console.error('❌ MongoDB connection error:', error);
        process.exit(1);
    });

// ❌ VULNÉRABLE: Endpoint de connexion avec injection NoSQL
app.post('/api/login', async (req, res) => {
    try {
        const { username, password } = req.body;

        console.log('🔍 Login attempt:', { username, password });

        // ❌ VULNÉRABILITÉ: Requête directe sans validation
        // Permet des injections comme: {"username": {"$ne": null}, "password": {"$ne": null}}
        const user = await db.collection('users').findOne({
            username: username,
            password: password
        });

        if (user) {
            console.log('✅ User authenticated:', user.username);
            res.json({
                success: true,
                message: 'Login successful',
                user: {
                    username: user.username,
                    email: user.email,
                    role: user.role,
                    secret: user.secret // ❌ VULNÉRABILITÉ: Expose des données sensibles
                }
            });
        } else {
            console.log('❌ Authentication failed');
            res.status(401).json({
                success: false,
                message: 'Invalid credentials'
            });
        }
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message // ❌ VULNÉRABILITÉ: Expose les détails d'erreur
        });
    }
});

// ❌ VULNÉRABLE: Recherche d'utilisateurs avec injection
app.get('/api/users/search', async (req, res) => {
    try {
        const { role, isActive, department } = req.query;

        console.log('🔍 User search:', { role, isActive, department });

        // ❌ VULNÉRABILITÉ: Construction de requête sans validation
        const query = {};
        if (role) query.role = role;
        if (isActive) query.isActive = isActive;
        if (department) query['profile.department'] = department;

        console.log('MongoDB query:', JSON.stringify(query));

        const users = await db.collection('users').find(query).toArray();

        res.json({
            success: true,
            users: users.map(user => ({
                username: user.username,
                email: user.email,
                role: user.role,
                isActive: user.isActive,
                department: user.profile?.department,
                secret: user.secret // ❌ VULNÉRABILITÉ: Fuite de données
            }))
        });
    } catch (error) {
        console.error('Search error:', error);
        res.status(500).json({
            success: false,
            message: 'Search failed',
            error: error.message
        });
    }
});

// ❌ VULNÉRABLE: Recherche d'articles avec injection
app.get('/api/articles/search', async (req, res) => {
    try {
        const { author, tags, isPublic } = req.query;

        console.log('🔍 Article search:', { author, tags, isPublic });

        // ❌ VULNÉRABILITÉ: Requête non sécurisée
        const query = {};
        if (author) query.author = author;
        if (tags) query.tags = tags;
        if (isPublic !== undefined) query.isPublic = isPublic;

        console.log('MongoDB query:', JSON.stringify(query));

        const articles = await db.collection('articles').find(query).toArray();

        res.json({
            success: true,
            articles: articles
        });
    } catch (error) {
        console.error('Article search error:', error);
        res.status(500).json({
            success: false,
            message: 'Search failed',
            error: error.message
        });
    }
});

// ❌ VULNÉRABLE: Mise à jour d'utilisateur
app.put('/api/users/:username', async (req, res) => {
    try {
        const { username } = req.params;
        const updateData = req.body;

        console.log('🔄 User update:', { username, updateData });

        // ❌ VULNÉRABILITÉ: Mise à jour directe sans validation
        const result = await db.collection('users').updateOne(
            { username: username },
            { $set: updateData }
        );

        res.json({
            success: true,
            message: 'User updated successfully',
            modifiedCount: result.modifiedCount
        });
    } catch (error) {
        console.error('Update error:', error);
        res.status(500).json({
            success: false,
            message: 'Update failed',
            error: error.message
        });
    }
});

// Page d'accueil avec documentation des vulnérabilités
app.get('/', (req, res) => {
    res.send(`
    <html>
      <head>
        <title>🚨 Vulnerable NoSQL Application</title>
        <style>
          body { font-family: Arial, sans-serif; margin: 40px; background: #f5f5f5; }
          .container { max-width: 1200px; background: white; padding: 30px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
          .vulnerability { background: #ffebee; padding: 20px; margin: 20px 0; border-left: 5px solid #f44336; border-radius: 5px; }
          .example { background: #f5f5f5; padding: 15px; font-family: monospace; border-radius: 5px; margin: 10px 0; }
          .warning { color: #d32f2f; font-weight: bold; }
          h1 { color: #d32f2f; }
          h2 { color: #1976d2; }
          .endpoint { background: #e3f2fd; padding: 15px; margin: 10px 0; border-radius: 5px; }
        </style>
      </head>
      <body>
        <div class="container">
          <h1>🚨 Application Vulnérable aux Injections NoSQL</h1>
          <p class="warning">⚠️ Cette application est intentionnellement vulnérable à des fins éducatives uniquement!</p>
          
          <h2>🎯 Vulnérabilités Implémentées</h2>
          
          <div class="vulnerability">
            <h3>1. Injection NoSQL dans l'authentification</h3>
            <div class="endpoint">
              <strong>POST /api/login</strong>
              <div class="example">
                Payload d'injection:
                {
                  "username": {"$ne": null},
                  "password": {"$ne": null}
                }
              </div>
              <p>Permet de se connecter sans connaître les identifiants!</p>
            </div>
          </div>

          <div class="vulnerability">
            <h3>2. Injection dans la recherche d'utilisateurs</h3>
            <div class="endpoint">
              <strong>GET /api/users/search?role=admin&isActive=true</strong>
              <div class="example">
                Injection via query string:
                /api/users/search?role[$ne]=guest&isActive=true
              </div>
              <p>Permet d'accéder à tous les utilisateurs non-guests.</p>
            </div>
          </div>

          <div class="vulnerability">
            <h3>3. Injection dans la recherche d'articles</h3>
            <div class="endpoint">
              <strong>GET /api/articles/search</strong>
              <div class="example">
                Pour voir tous les articles (même privés):
                /api/articles/search?isPublic[$ne]=null
              </div>
              <p>Permet d'accéder aux articles privés!</p>
            </div>
          </div>

          <div class="vulnerability">
            <h3>4. Injection dans la mise à jour</h3>
            <div class="endpoint">
              <strong>PUT /api/users/:username</strong>
              <div class="example">
                Payload malveillant:
                {"$set": {"role": "admin", "password": "hacked"}}
              </div>
              <p>Permet de modifier n'importe quel champ utilisateur!</p>
            </div>
          </div>

          <h2>🧪 Tests avec curl</h2>
          <div class="example">
# 1. Injection de connexion (bypass auth)
curl -X POST https://vulnerable.localhost/api/login \\
  -H "Content-Type: application/json" \\
  -d '{"username": {"$ne": null}, "password": {"$ne": null}}'

# 2. Récupérer tous les utilisateurs
curl "https://vulnerable.localhost/api/users/search?role[\$ne]=null"

# 3. Voir tous les articles (même privés)
curl "https://vulnerable.localhost/api/articles/search?isPublic[\$ne]=null"

# 4. Élever ses privilèges
curl -X PUT https://vulnerable.localhost/api/users/testuser \\
  -H "Content-Type: application/json" \\
  -d '{"role": "admin"}'
          </div>

          <h2>🔗 Liens Utiles</h2>
          <ul>
            <li><a href="https://mongo.localhost" target="_blank">🗄️ MongoDB Admin (admin/admin123)</a></li>
            <li><a href="https://secure.localhost" target="_blank">🛡️ Version Sécurisée</a></li>
            <li><a href="https://traefik.localhost:8080" target="_blank">🔄 Traefik Dashboard</a></li>
          </ul>

          <h2>📚 Objectifs d'Apprentissage</h2>
          <ol>
            <li>Comprendre les injections NoSQL</li>
            <li>Identifier les points d'entrée vulnérables</li>
            <li>Exploiter les vulnérabilités de manière éthique</li>
            <li>Implémenter les corrections appropriées</li>
          </ol>

          <p class="warning">
            ⚠️ Utilisez ces techniques uniquement dans un environnement contrôlé et avec autorisation!
          </p>
        </div>
      </body>
    </html>
  `);
});

app.listen(port, () => {
    console.log(`🚨 Vulnerable NoSQL app running on port ${port}`);
    console.log(`🌐 Access: https://vulnerable.localhost`);
    console.log(`⚠️  WARNING: This application is intentionally vulnerable!`);
});