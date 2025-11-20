FROM node:18-alpine

# Installer FFmpeg
RUN apk add --no-cache ffmpeg

WORKDIR /app

# Copier les fichiers package
COPY server/package*.json ./server/

# Installer les dépendances
RUN cd server && npm install --production

# Copier le code source
COPY server ./server
COPY public ./public

# Créer les dossiers nécessaires
RUN mkdir -p /app/server/videos /app/data

# Exposer le port
EXPOSE 3000

# Démarrer l'application
CMD ["node", "server/server.js"]