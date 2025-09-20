# Traefik + Nginx avec HTTPS Auto-généré

Cette configuration fournit un reverse proxy Traefik avec des certificats HTTPS automatiques et des services Nginx.

## 🚀 Démarrage rapide

### 1. Préparation de l'environnement

Créez le network externe :
```bash
docker network create traefik-frontend-v3
```

### 2. Structure des fichiers

Créez l'arborescence suivante :
```
project/
├── docker-compose.yml
├── nginx.conf
├── app-nginx.conf
├── html/
│   └── index.html
├── app/
│   └── index.html
└── letsencrypt/
```

### 3. Création des fichiers HTML

**html/index.html** :
```html
<!DOCTYPE html>
<html>
<head>
    <title>Nginx via Traefik HTTPS</title>
</head>
<body>
    <h1>🔒 Site sécurisé avec HTTPS</h1>
    <p>Ce site est servi par Nginx via Traefik avec certificat auto-généré.</p>
    <p>URL: https://nginx.localhost</p>
</body>
</html>
```

**app/index.html** :
```html
<!DOCTYPE html>
<html>
<head>
    <title>App via Traefik HTTPS</title>
</head>
<body>
    <h1>🚀 Application sécurisée</h1>
    <p>Application servie par Nginx via Traefik avec HTTPS.</p>
    <p>URL: https://app.localhost</p>
</body>
</html>
```

### 4. Configuration

1. **Modifiez l'email dans docker-compose.yml** :
    - Remplacez `your-email@example.com` par votre vraie adresse email

2. **Pour la production**, changez :
   ```yaml
   - --certificatesresolvers.myresolver.acme.caserver=https://acme-staging-v02.api.letsencrypt.org/directory
   ```
   en :
   ```yaml
   - --certificatesresolvers.myresolver.acme.caserver=https://acme-v02.api.letsencrypt.org/directory
   ```

### 5. Démarrage

```bash
# Créer les dossiers
mkdir -p html app letsencrypt
chmod 600 letsencrypt

# Démarrer les services
docker-compose up -d

# Vérifier les logs
docker-compose logs -f traefik
```

## 🔗 Accès aux services

| Service | URL | Description |
|---------|-----|-------------|
| Traefik Dashboard | http://localhost:8080 | Interface d'administration |
| Nginx Site | https://nginx.localhost | Site principal Nginx |
| App Nginx | https://app.localhost | Application Nginx |
| Whoami | https://whoami.localhost | Service de test |
| Maildev | https://maildev.localhost | Interface mail de développement |

## 🔧 Configuration avancée

### Certificats Let's Encrypt

- **Staging** (par défaut) : certificats de test, pas de limite de génération
- **Production** : certificats valides, limite de 5 par semaine par domaine

### Ajout de nouveaux services

Pour ajouter un service avec HTTPS automatique :

```yaml
myservice:
  image: myimage
  networks:
    - traefik-frontend-v3
  labels:
    - "traefik.enable=true"
    - "traefik.http.routers.myservice.rule=Host(`myservice.localhost`)"
    - "traefik.http.routers.myservice.entrypoints=websecure"
    - "traefik.http.routers.myservice.tls=true"
    - "traefik.http.routers.myservice.tls.certresolver=myresolver"
    - "traefik.http.services.myservice.loadbalancer.server.port=80"
```

### Domaines personnalisés

Pour utiliser vos propres domaines :

1. Modifiez les règles `Host()` dans les labels
2. Pointez vos domaines vers votre serveur
3. Changez vers le serveur ACME de production

## 🛠️ Dépannage

### Vérification des certificats
```bash
# Voir les certificats générés
docker-compose exec traefik cat /letsencrypt/acme.json | jq .

# Logs des certificats
docker-compose logs traefik | grep -i acme
```

### Problèmes courants

1. **Certificats non générés** :
    - Vérifiez que les domaines pointent vers votre serveur
    - Vérifiez les logs ACME
    - Utilisez le serveur staging pour les tests

2. **Erreur 502** :
    - Vérifiez que le service backend fonctionne
    - Vérifiez le port dans les labels

3. **Network non trouvé** :
    - Créez le network : `docker network create traefik-frontend-v3`

### Commandes utiles

```bash
# Redémarrer Traefik uniquement
docker-compose restart traefik

# Voir l'état des services
docker-compose ps

# Suivre les logs en temps réel
docker-compose logs -f

# Nettoyer et redémarrer
docker-compose down && docker-compose up -d
```

## 🔒 Sécurité

- Tous les services HTTP sont automatiquement redirigés vers HTTPS
- Les certificats sont renouvelés automatiquement
- Les logs d'accès sont activés
- Le dashboard Traefik est en mode insecure (pour le développement uniquement)

Pour la production, désactivez le mode insecure et ajoutez une authentification au dashboard.