# Plateforme de Vidéos de Formation - Installation Complète

## Structure du projet

```
video-platform/
├── docker-compose.yml
├── Dockerfile
├── .env
├── server/
│   ├── package.json
│   ├── server.js
│   └── videos/          (stockage des vidéos)
└── public/
    ├── index.html
    ├── style.css
    └── app.js
```

## 1. docker-compose.yml

```yaml
version: '3.8'

services:
  video-platform:
    build: .
    container_name: video_training_platform
    ports:
      - "3000:3000"
    volumes:
      - ./server/videos:/app/server/videos
      - ./data:/app/data
    environment:
      - NODE_ENV=production
      - ADMIN_PASSWORD=${ADMIN_PASSWORD:-admin123}
      - PORT=3000
    restart: unless-stopped
```

## 2. Dockerfile

```dockerfile
FROM node:18-alpine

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
```

## 3. .env

```env
ADMIN_PASSWORD=admin123
PORT=3000
```

## 4. server/package.json

```json
{
  "name": "video-training-platform",
  "version": "1.0.0",
  "description": "Plateforme de vidéos de formation",
  "main": "server.js",
  "scripts": {
    "start": "node server.js",
    "dev": "nodemon server.js"
  },
  "dependencies": {
    "express": "^4.18.2",
    "multer": "^1.4.5-lts.1",
    "cors": "^2.8.5",
    "sqlite3": "^5.1.6"
  },
  "devDependencies": {
    "nodemon": "^3.0.1"
  }
}
```

## 5. server/server.js

```javascript
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));
app.use('/videos', express.static(path.join(__dirname, 'videos')));

// Base de données SQLite
const dbPath = path.join(__dirname, '../data/videos.db');
const db = new sqlite3.Database(dbPath);

// Créer la table si elle n'existe pas
db.run(`
  CREATE TABLE IF NOT EXISTS videos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    filename TEXT NOT NULL,
    url TEXT,
    size INTEGER,
    duration INTEGER,
    views INTEGER DEFAULT 0,
    uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

// Configuration Multer pour l'upload
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, 'videos');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 500 * 1024 * 1024 }, // 500 MB max
  fileFilter: (req, file, cb) => {
    const allowedTypes = /mp4|webm|ogg|mov|avi/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    
    if (mimetype && extname) {
      return cb(null, true);
    } else {
      cb(new Error('Seuls les fichiers vidéo sont acceptés!'));
    }
  }
});

// Middleware d'authentification admin
const checkAdmin = (req, res, next) => {
  const password = req.headers['x-admin-password'];
  if (password === ADMIN_PASSWORD) {
    next();
  } else {
    res.status(401).json({ error: 'Non autorisé' });
  }
};

// Routes API

// Obtenir toutes les vidéos
app.get('/api/videos', (req, res) => {
  db.all('SELECT * FROM videos ORDER BY uploaded_at DESC', [], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

// Obtenir une vidéo spécifique
app.get('/api/videos/:id', (req, res) => {
  db.get('SELECT * FROM videos WHERE id = ?', [req.params.id], (err, row) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (!row) {
      res.status(404).json({ error: 'Vidéo non trouvée' });
      return;
    }
    res.json(row);
  });
});

// Incrémenter les vues
app.post('/api/videos/:id/view', (req, res) => {
  db.run('UPDATE videos SET views = views + 1 WHERE id = ?', [req.params.id], function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json({ success: true });
  });
});

// Upload vidéo (Admin)
app.post('/api/videos/upload', checkAdmin, upload.single('video'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Aucun fichier téléchargé' });
  }

  const { title, description } = req.body;
  const filename = req.file.filename;
  const size = req.file.size;

  db.run(
    'INSERT INTO videos (title, description, filename, size) VALUES (?, ?, ?, ?)',
    [title, description || '', filename, size],
    function(err) {
      if (err) {
        // Supprimer le fichier en cas d'erreur
        fs.unlinkSync(req.file.path);
        res.status(500).json({ error: err.message });
        return;
      }
      res.json({
        id: this.lastID,
        title,
        description,
        filename,
        size
      });
    }
  );
});

// Ajouter vidéo via URL (Admin)
app.post('/api/videos/add-url', checkAdmin, (req, res) => {
  const { title, description, url } = req.body;
  
  if (!title || !url) {
    return res.status(400).json({ error: 'Titre et URL requis' });
  }

  db.run(
    'INSERT INTO videos (title, description, filename, url) VALUES (?, ?, ?, ?)',
    [title, description || '', 'external', url],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.json({
        id: this.lastID,
        title,
        description,
        url
      });
    }
  );
});

// Supprimer une vidéo (Admin)
app.delete('/api/videos/:id', checkAdmin, (req, res) => {
  // D'abord récupérer les infos de la vidéo
  db.get('SELECT * FROM videos WHERE id = ?', [req.params.id], (err, row) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (!row) {
      res.status(404).json({ error: 'Vidéo non trouvée' });
      return;
    }

    // Supprimer le fichier physique si ce n'est pas une URL externe
    if (row.filename !== 'external') {
      const filePath = path.join(__dirname, 'videos', row.filename);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    // Supprimer de la base de données
    db.run('DELETE FROM videos WHERE id = ?', [req.params.id], function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.json({ success: true });
    });
  });
});

// Vérifier le mot de passe admin
app.post('/api/admin/verify', (req, res) => {
  const { password } = req.body;
  if (password === ADMIN_PASSWORD) {
    res.json({ success: true });
  } else {
    res.status(401).json({ success: false });
  }
});

// Démarrer le serveur
app.listen(PORT, () => {
  console.log(`🎥 Serveur démarré sur le port ${PORT}`);
  console.log(`📁 Vidéos stockées dans: ${path.join(__dirname, 'videos')}`);
  console.log(`🔐 Mot de passe admin: ${ADMIN_PASSWORD}`);
});

// Gestion propre de l'arrêt
process.on('SIGTERM', () => {
  db.close();
  process.exit(0);
});
```

## 6. public/index.html

```html
<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Plateforme de Vidéos de Formation</title>
    <link rel="stylesheet" href="style.css">
</head>
<body>
    <header>
        <div class="container">
            <h1>
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <polygon points="5 3 19 12 5 21 5 3"></polygon>
                </svg>
                Formation Vidéos
            </h1>
            <div class="header-actions">
                <button id="adminBtn" class="btn-secondary">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                        <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                    </svg>
                    Admin
                </button>
            </div>
        </div>
    </header>

    <main class="container">
        <div id="searchSection" class="search-section">
            <input type="text" id="searchInput" placeholder="Rechercher une vidéo..." class="search-input">
        </div>

        <div id="videoGrid" class="video-grid"></div>

        <div id="videoPlayer" class="video-player" style="display: none;">
            <button id="backBtn" class="btn-secondary">← Retour</button>
            <div class="player-container">
                <video id="player" controls></video>
                <div id="externalPlayer" style="display: none;"></div>
            </div>
            <div class="video-info">
                <h2 id="videoTitle"></h2>
                <div class="video-meta">
                    <span id="videoViews">0 vues</span>
                    <span id="videoDate"></span>
                </div>
                <p id="videoDescription"></p>
                <button id="deleteBtn" class="btn-danger" style="display: none;">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                        <polyline points="3 6 5 6 21 6"></polyline>
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                    </svg>
                    Supprimer
                </button>
            </div>
        </div>
    </main>

    <!-- Modal Admin Login -->
    <div id="adminModal" class="modal">
        <div class="modal-content">
            <h2>Connexion Admin</h2>
            <input type="password" id="adminPassword" placeholder="Mot de passe" class="input">
            <div class="modal-actions">
                <button id="loginBtn" class="btn-primary">Connexion</button>
                <button id="cancelBtn" class="btn-secondary">Annuler</button>
            </div>
            <p class="hint">Mot de passe par défaut: admin123</p>
        </div>
    </div>

    <!-- Modal Admin Panel -->
    <div id="adminPanel" class="modal">
        <div class="modal-content admin-panel">
            <h2>Administration</h2>
            
            <div class="admin-tabs">
                <button class="tab-btn active" data-tab="upload">Upload Vidéo</button>
                <button class="tab-btn" data-tab="url">Ajouter URL</button>
            </div>

            <div id="uploadTab" class="tab-content active">
                <form id="uploadForm">
                    <input type="text" id="uploadTitle" placeholder="Titre de la vidéo" required class="input">
                    <textarea id="uploadDescription" placeholder="Description (optionnelle)" class="input"></textarea>
                    <input type="file" id="videoFile" accept="video/*" required class="input">
                    <div id="uploadProgress" style="display: none;">
                        <div class="progress-bar">
                            <div id="progressFill" class="progress-fill"></div>
                        </div>
                        <p id="progressText">0%</p>
                    </div>
                    <button type="submit" class="btn-primary">Télécharger</button>
                </form>
            </div>

            <div id="urlTab" class="tab-content">
                <form id="urlForm">
                    <input type="text" id="urlTitle" placeholder="Titre de la vidéo" required class="input">
                    <textarea id="urlDescription" placeholder="Description (optionnelle)" class="input"></textarea>
                    <input type="url" id="videoUrl" placeholder="URL de la vidéo (YouTube, Vimeo, MP4...)" required class="input">
                    <button type="submit" class="btn-primary">Ajouter</button>
                </form>
            </div>

            <button id="closeAdminBtn" class="btn-secondary">Fermer</button>
        </div>
    </div>

    <script src="app.js"></script>
</body>
</html>
```

## 7. public/style.css

```css
* {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
}

body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
    background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
    min-height: 100vh;
    color: #fff;
}

.container {
    max-width: 1400px;
    margin: 0 auto;
    padding: 0 20px;
}

header {
    background: rgba(0, 0, 0, 0.3);
    backdrop-filter: blur(10px);
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    padding: 20px 0;
    position: sticky;
    top: 0;
    z-index: 100;
}

header .container {
    display: flex;
    justify-content: space-between;
    align-items: center;
}

h1 {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 24px;
    color: #fff;
}

h1 svg {
    color: #3b82f6;
}

.header-actions {
    display: flex;
    gap: 10px;
}

.btn-primary, .btn-secondary, .btn-danger {
    padding: 10px 20px;
    border: none;
    border-radius: 8px;
    cursor: pointer;
    font-size: 14px;
    font-weight: 600;
    display: flex;
    align-items: center;
    gap: 8px;
    transition: all 0.3s ease;
}

.btn-primary {
    background: #3b82f6;
    color: white;
}

.btn-primary:hover {
    background: #2563eb;
    transform: translateY(-2px);
}

.btn-secondary {
    background: rgba(255, 255, 255, 0.1);
    color: white;
}

.btn-secondary:hover {
    background: rgba(255, 255, 255, 0.2);
}

.btn-danger {
    background: #ef4444;
    color: white;
}

.btn-danger:hover {
    background: #dc2626;
}

.search-section {
    margin: 30px 0;
}

.search-input {
    width: 100%;
    max-width: 600px;
    padding: 15px 20px;
    background: rgba(255, 255, 255, 0.1);
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 12px;
    color: white;
    font-size: 16px;
}

.search-input::placeholder {
    color: rgba(255, 255, 255, 0.5);
}

.search-input:focus {
    outline: none;
    border-color: #3b82f6;
    box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}

.video-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
    gap: 24px;
    margin-bottom: 40px;
}

.video-card {
    background: rgba(255, 255, 255, 0.05);
    border-radius: 12px;
    overflow: hidden;
    cursor: pointer;
    transition: all 0.3s ease;
}

.video-card:hover {
    transform: translateY(-8px);
    box-shadow: 0 20px 40px rgba(59, 130, 246, 0.3);
}

.video-thumbnail {
    aspect-ratio: 16/9;
    background: linear-gradient(135deg, #3b82f6 0%, #1e40af 100%);
    display: flex;
    align-items: center;
    justify-content: center;
}

.video-thumbnail svg {
    opacity: 0.7;
}

.video-card-info {
    padding: 16px;
}

.video-card-title {
    font-size: 16px;
    font-weight: 600;
    margin-bottom: 8px;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
}

.video-card-description {
    font-size: 14px;
    color: rgba(255, 255, 255, 0.6);
    margin-bottom: 12px;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
}

.video-card-meta {
    display: flex;
    justify-content: space-between;
    font-size: 13px;
    color: rgba(255, 255, 255, 0.5);
}

.video-player {
    margin: 30px 0;
}

.player-container {
    margin: 20px 0;
    border-radius: 12px;
    overflow: hidden;
    background: #000;
}

#player {
    width: 100%;
    aspect-ratio: 16/9;
    display: block;
}

#externalPlayer iframe {
    width: 100%;
    aspect-ratio: 16/9;
    border: none;
}

.video-info {
    background: rgba(255, 255, 255, 0.05);
    padding: 24px;
    border-radius: 12px;
    margin-top: 20px;
}

.video-info h2 {
    margin-bottom: 12px;
}

.video-meta {
    display: flex;
    gap: 20px;
    margin-bottom: 16px;
    color: rgba(255, 255, 255, 0.6);
    font-size: 14px;
}

.video-info p {
    color: rgba(255, 255, 255, 0.8);
    line-height: 1.6;
    white-space: pre-wrap;
}

.modal {
    display: none;
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.8);
    backdrop-filter: blur(5px);
    z-index: 1000;
    align-items: center;
    justify-content: center;
}

.modal.active {
    display: flex;
}

.modal-content {
    background: #1e293b;
    padding: 30px;
    border-radius: 16px;
    max-width: 500px;
    width: 90%;
    max-height: 90vh;
    overflow-y: auto;
}

.modal-content.admin-panel {
    max-width: 600px;
}

.modal-content h2 {
    margin-bottom: 20px;
}

.input {
    width: 100%;
    padding: 12px 16px;
    background: rgba(255, 255, 255, 0.1);
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 8px;
    color: white;
    font-size: 14px;
    margin-bottom: 12px;
}

.input:focus {
    outline: none;
    border-color: #3b82f6;
}

textarea.input {
    resize: vertical;
    min-height: 80px;
    font-family: inherit;
}

.modal-actions {
    display: flex;
    gap: 10px;
    margin-top: 20px;
}

.modal-actions button {
    flex: 1;
}

.hint {
    margin-top: 15px;
    font-size: 13px;
    color: rgba(255, 255, 255, 0.5);
}

.admin-tabs {
    display: flex;
    gap: 10px;
    margin-bottom: 20px;
    border-bottom: 2px solid rgba(255, 255, 255, 0.1);
}

.tab-btn {
    padding: 10px 20px;
    background: none;
    border: none;
    color: rgba(255, 255, 255, 0.6);
    cursor: pointer;
    font-size: 14px;
    font-weight: 600;
    border-bottom: 2px solid transparent;
    margin-bottom: -2px;
    transition: all 0.3s ease;
}

.tab-btn:hover {
    color: white;
}

.tab-btn.active {
    color: #3b82f6;
    border-bottom-color: #3b82f6;
}

.tab-content {
    display: none;
}

.tab-content.active {
    display: block;
}

.progress-bar {
    width: 100%;
    height: 8px;
    background: rgba(255, 255, 255, 0.1);
    border-radius: 4px;
    overflow: hidden;
    margin-bottom: 8px;
}

.progress-fill {
    height: 100%;
    background: #3b82f6;
    transition: width 0.3s ease;
}

#progressText {
    text-align: center;
    color: rgba(255, 255, 255, 0.8);
    font-size: 14px;
}

.empty-state {
    text-align: center;
    padding: 60px 20px;
    color: rgba(255, 255, 255, 0.5);
}

@media (max-width: 768px) {
    .video-grid {
        grid-template-columns: 1fr;
    }
    
    header .container {
        flex-direction: column;
        gap: 15px;
    }
}
```

## 8. public/app.js

```javascript
const API_URL = window.location.origin;
let isAdmin = false;
let adminPassword = '';
let videos = [];
let currentVideo = null;

// Éléments DOM
const elements = {
    videoGrid: document.getElementById('videoGrid'),
    videoPlayer: document.getElementById('videoPlayer'),
    searchInput: document.getElementById('searchInput'),
    adminBtn: document.getElementById('adminBtn'),
    adminModal: document.getElementById('adminModal'),
    adminPanel: document.getElementById('adminPanel'),
    adminPassword: document.getElementById('adminPassword'),
    loginBtn: document.getElementById('loginBtn'),
    cancelBtn: document.getElementById('cancelBtn'),
    closeAdminBtn: document.getElementById('closeAdminBtn'),
    backBtn: document.getElementById('backBtn'),
    player: document.getElementById('player'),
    externalPlayer: document.getElementById('externalPlayer'),
    videoTitle: document.getElementById('videoTitle'),
    videoViews: document.getElementById('videoViews'),
    videoDate: document.getElementById('videoDate'),
    videoDescription: document.getElementById('videoDescription'),
    deleteBtn: document.getElementById('deleteBtn'),
    uploadForm: document.getElementById('uploadForm'),
    urlForm: document.getElementById('urlForm'),
    uploadProgress: document.getElementById('uploadProgress'),
    progressFill: document.getElementById('progressFill'),
    progressText: document.getElementById('progressText')
};

// Charger les vidéos
async function loadVideos() {
    try {
        const response = await fetch(`${API_URL}/api/videos`);
        videos = await response.json();
        renderVideos();
    } catch (error) {
        console.error('Erreur chargement vidéos:', error);
    }
}

// Afficher les vidéos
function renderVideos(filteredVideos = videos) {
    if (filteredVideos.length === 0) {
        elements.videoGrid.innerHTML = `
            <div class="empty-state">
                <p>Aucune vidéo disponible${videos.length > 0 ? ' pour cette recherche' : ''}.</p>
            </div>
        `;
        return;
    }

    elements.videoGrid.innerHTML = filteredVideos.map(video => `
        <div class="video-card" onclick="playVideo(${video.id})">
            <div class="video-thumbnail">
                <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2">
                    <polygon points="5 3 19 12 5 21 5 3"></polygon>
                </svg>
            </div>
            <div class="video-card-info">
                <div class="video-card-title">${escapeHtml(video.title)}</div>
                ${video.description ? `<div class="video-card-description">${escapeHtml(video.description)}</div>` : ''}
                <div class="video-card-meta">
                    <span>${video.views || 0} vues</span>
                    <span>${formatDate(video.uploaded_at)}</span>
                </div>
            </div>
        </div>
    `).join('');
}

// Lire une vidéo
async function playVideo(videoId) {
    const video = videos.find(v => v.id === videoId);
    if (!video) return;

    currentVideo = video;
    elements.videoGrid.style.display = 'none';
    document.getElementById('searchSection').style.display = 'none';
    elements.videoPlayer.style.display = 'block';

    elements.videoTitle.textContent = video.title;
    elements.videoViews.textContent = `${video.views || 0} vues`;
    elements.videoDate.textContent = formatDate(video.uploaded_at);
    elements.videoDescription.textContent = video.description || '';

    if (isAdmin) {
        elements.deleteBtn.style.display = 'flex';
    }

    // Incrémenter les vues
    await fetch(`${API_URL}/api/videos/${videoId}/view`, { method: 'POST' });

    // Afficher la vidéo
    if (video.filename === 'external') {
        elements.player.style.display = 'none';
        elements.externalPlayer.style.display = 'block';
        elements.externalPlayer.innerHTML = getEmbedCode(video.url);
    } else {
        elements.player.style.display = 'block';
        elements.externalPlayer.style.display = 'none';
        elements.player.src = `${API_URL}/videos/${video.filename}`;
        elements.player.load();
    }
}

// Générer le code embed
function getEmbedCode(url) {
    // YouTube
    if (url.includes('youtube.com') || url.includes('youtu.be')) {
        const videoId = url.includes('youtu.be') 
            ? url.split('youtu.be/')[1]?.split('?')[0]
            : url.split('v=')[1]?.split('&')[0];
        return `<iframe src="https://www.youtube.com/embed/${videoId}" allowfullscreen></iframe>`;
    }
    
    // Vimeo
    if (url.includes('vimeo.com')) {
        const videoId = url.split('vimeo.com/')[1]?.split('?')[0];
        return `<iframe src="https://player.vimeo.com/video/${videoId}" allowfullscreen></iframe>`;
    }
    
    // Vidéo directe
    return `<video src="${url}" controls style="width: 100%;"></video>`;
}

// Retour à la liste
elements.backBtn.addEventListener('click', () => {
    elements.videoPlayer.style.display = 'none';
    document.getElementById('searchSection').style.display = 'block';
    elements.videoGrid.style.display = 'grid';
    elements.player.pause();
    elements.player.src = '';
    elements.deleteBtn.style.display = 'none';
    currentVideo = null;
});

// Recherche
elements.searchInput.addEventListener('input', (e) => {
    const term = e.target.value.toLowerCase();
    const filtered = videos.filter(video => 
        video.title.toLowerCase().includes(term) || 
        (video.description && video.description.toLowerCase().includes(term))
    );
    renderVideos(filtered);
});

// Connexion admin
elements.adminBtn.addEventListener('click', () => {
    if (isAdmin) {
        elements.adminPanel.classList.add('active');
    } else {
        elements.adminModal.classList.add('active');
    }
});

elements.loginBtn.addEventListener('click', async () => {
    const password = elements.adminPassword.value;
    
    try {
        const response = await fetch(`${API_URL}/api/admin/verify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password })
        });
        
        if (response.ok) {
            isAdmin = true;
            adminPassword = password;
            elements.adminModal.classList.remove('active');
            elements.adminPassword.value = '';
            elements.adminBtn.innerHTML = `
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path>
                </svg>
                Admin Connecté
            `;
            elements.adminPanel.classList.add('active');
        } else {
            alert('Mot de passe incorrect');
        }
    } catch (error) {
        alert('Erreur de connexion');
    }
});

elements.cancelBtn.addEventListener('click', () => {
    elements.adminModal.classList.remove('active');
    elements.adminPassword.value = '';
});

elements.closeAdminBtn.addEventListener('click', () => {
    elements.adminPanel.classList.remove('active');
});

// Tabs admin
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
        
        btn.classList.add('active');
        document.getElementById(btn.dataset.tab + 'Tab').classList.add('active');
    });
});

// Upload vidéo
elements.uploadForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const title = document.getElementById('uploadTitle').value;
    const description = document.getElementById('uploadDescription').value;
    const file = document.getElementById('videoFile').files[0];
    
    if (!file) {
        alert('Sélectionnez un fichier');
        return;
    }
    
    const formData = new FormData();
    formData.append('video', file);
    formData.append('title', title);
    formData.append('description', description);
    
    elements.uploadProgress.style.display = 'block';
    
    try {
        const xhr = new XMLHttpRequest();
        
        xhr.upload.addEventListener('progress', (e) => {
            if (e.lengthComputable) {
                const percent = (e.loaded / e.total) * 100;
                elements.progressFill.style.width = percent + '%';
                elements.progressText.textContent = Math.round(percent) + '%';
            }
        });
        
        xhr.addEventListener('load', () => {
            if (xhr.status === 200) {
                alert('Vidéo uploadée avec succès !');
                elements.uploadForm.reset();
                elements.uploadProgress.style.display = 'none';
                elements.progressFill.style.width = '0%';
                loadVideos();
                elements.adminPanel.classList.remove('active');
            } else {
                alert('Erreur lors de l\'upload');
            }
        });
        
        xhr.addEventListener('error', () => {
            alert('Erreur réseau');
            elements.uploadProgress.style.display = 'none';
        });
        
        xhr.open('POST', `${API_URL}/api/videos/upload`);
        xhr.setRequestHeader('X-Admin-Password', adminPassword);
        xhr.send(formData);
        
    } catch (error) {
        alert('Erreur lors de l\'upload');
        elements.uploadProgress.style.display = 'none';
    }
});

// Ajouter URL
elements.urlForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const title = document.getElementById('urlTitle').value;
    const description = document.getElementById('urlDescription').value;
    const url = document.getElementById('videoUrl').value;
    
    try {
        const response = await fetch(`${API_URL}/api/videos/add-url`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Admin-Password': adminPassword
            },
            body: JSON.stringify({ title, description, url })
        });
        
        if (response.ok) {
            alert('Vidéo ajoutée avec succès !');
            elements.urlForm.reset();
            loadVideos();
            elements.adminPanel.classList.remove('active');
        } else {
            alert('Erreur lors de l\'ajout');
        }
    } catch (error) {
        alert('Erreur réseau');
    }
});

// Supprimer vidéo
elements.deleteBtn.addEventListener('click', async () => {
    if (!currentVideo || !confirm('Êtes-vous sûr de vouloir supprimer cette vidéo ?')) {
        return;
    }
    
    try {
        const response = await fetch(`${API_URL}/api/videos/${currentVideo.id}`, {
            method: 'DELETE',
            headers: {
                'X-Admin-Password': adminPassword
            }
        });
        
        if (response.ok) {
            alert('Vidéo supprimée avec succès !');
            elements.backBtn.click();
            loadVideos();
        } else {
            alert('Erreur lors de la suppression');
        }
    } catch (error) {
        alert('Erreur réseau');
    }
});

// Utilitaires
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function formatDate(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now - date;
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    
    if (days === 0) return 'Aujourd\'hui';
    if (days === 1) return 'Hier';
    if (days < 7) return `Il y a ${days} jours`;
    if (days < 30) return `Il y a ${Math.floor(days / 7)} semaines`;
    if (days < 365) return `Il y a ${Math.floor(days / 30)} mois`;
    return `Il y a ${Math.floor(days / 365)} ans`;
}

function formatFileSize(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

// Initialisation
loadVideos();
```

---

## 📋 Instructions d'installation

### 1. Créer la structure des dossiers

```bash
mkdir -p video-platform/server/videos
mkdir -p video-platform/data
mkdir -p video-platform/public
cd video-platform
```

### 2. Créer tous les fichiers

Copiez chaque fichier du guide ci-dessus dans les bons emplacements.

### 3. Installer les dépendances

```bash
cd server
npm install
cd ..
```

### 4. Démarrer avec Docker

```bash
# Build et démarrage
docker-compose up -d

# Voir les logs
docker-compose logs -f

# Arrêter
docker-compose down
```

### 5. Ou démarrer sans Docker (développement)

```bash
cd server
npm start
```

L'application sera accessible sur: **http://localhost:3000**

---

## 🔧 Configuration

### Changer le mot de passe admin

Éditez le fichier `.env`:
```env
ADMIN_PASSWORD=votre_mot_de_passe_securise
```

### Changer le port

```env
PORT=8080
```

Puis redémarrez: `docker-compose restart`

---

## 📖 Utilisation

### Pour les utilisateurs:
1. Accédez à http://votre-serveur:3000
2. Regardez les vidéos directement (pas de connexion requise)
3. Utilisez la barre de recherche

### Pour l'admin:
1. Cliquez sur "Admin"
2. Entrez le mot de passe (défaut: admin123)
3. **Upload vidéo**: Téléchargez des fichiers MP4/WebM (jusqu'à 500MB)
4. **Ajouter URL**: Ajoutez des liens YouTube/Vimeo
5. Supprimez des vidéos depuis le lecteur

---

## 💾 Stockage

- **Vidéos**: `./server/videos/`
- **Base de données**: `./data/videos.db` (SQLite)
- Tout est persisté même après redémarrage

---

## 🔒 Sécurité

- Mot de passe admin configurable
- Validation des types de fichiers
- Limite de taille de fichier (500MB)
- Pas d'accès direct aux fichiers système

---

## 📊 Formats vidéo supportés

- **Upload direct**: MP4, WebM, OGG, MOV, AVI
- **URL externes**: YouTube, Vimeo, liens MP4 directs

---

## 🚀 Améliora