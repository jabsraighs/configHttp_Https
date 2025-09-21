FROM node:18-alpine

WORKDIR /app

# Copie des fichiers package
COPY package*.json ./

# Installation des dépendances
RUN npm install

# Copie du code source
COPY ../vulnerable-app .

# Exposition du port
EXPOSE 3000

# Commande de démarrage
CMD ["npm", "start"]