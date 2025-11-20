const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const ffmpeg = require('fluent-ffmpeg');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));
// app.use('/videos', express.static(path.join(__dirname, 'videos')));
app.use('/thumbnails', express.static(path.join(__dirname, 'thumbnails')));


// Route spéciale pour le streaming vidéo avec range support
app.get('/videos/:filename', (req, res) => {
  const filename = req.params.filename;
  const videoPath = path.join(__dirname, 'videos', filename);
  
  if (!fs.existsSync(videoPath)) {
    return res.status(404).send('Vidéo non trouvée');
  }

  const stat = fs.statSync(videoPath);
  const fileSize = stat.size;
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, "").split("-");
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    const chunksize = (end - start) + 1;
    const file = fs.createReadStream(videoPath, { start, end });
    const head = {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunksize,
      'Content-Type': 'video/mp4',
    };
    res.writeHead(206, head);
    file.pipe(res);
  } else {
    const head = {
      'Content-Length': fileSize,
      'Content-Type': 'video/mp4',
    };
    res.writeHead(200, head);
    fs.createReadStream(videoPath).pipe(res);
  }
});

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
// Configuration Multer pour l'upload
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, 'videos');
    const thumbDir = path.join(__dirname, 'thumbnails');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    if (!fs.existsSync(thumbDir)) {
      fs.mkdirSync(thumbDir, { recursive: true });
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


// Générer thumbnail depuis une vidéo
function generateThumbnail(videoPath, outputPath) {
  return new Promise((resolve, reject) => {
    ffmpeg(videoPath)
      .screenshots({
        timestamps: ['10%'],
        filename: path.basename(outputPath),
        folder: path.dirname(outputPath),
        size: '1280x720'
      })
      .on('end', () => resolve(outputPath))
      .on('error', (err) => reject(err));
  });
}

// Upload vidéo (Admin)
app.post('/api/videos/upload', checkAdmin, upload.single('video'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Aucun fichier téléchargé' });
  }

  const { title, description } = req.body;
  const filename = req.file.filename;
  const size = req.file.size;
  const thumbnailFilename = filename.replace(/\.[^/.]+$/, '') + '.jpg';
  const thumbnailPath = path.join(__dirname, 'thumbnails', thumbnailFilename);

  // Générer le thumbnail
  try {
    await generateThumbnail(req.file.path, thumbnailPath);
  } catch (err) {
    console.log('Erreur génération thumbnail:', err.message);
    // Continue même si le thumbnail échoue
  }

  db.run(
    'INSERT INTO videos (title, description, filename, size) VALUES (?, ?, ?, ?)',
    [title, description || '', filename, size],
    function(err) {
      if (err) {
        // Supprimer les fichiers en cas d'erreur
        fs.unlinkSync(req.file.path);
        if (fs.existsSync(thumbnailPath)) {
          fs.unlinkSync(thumbnailPath);
        }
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
      const thumbnailFilename = row.filename.replace(/\.[^/.]+$/, '') + '.jpg';
      const thumbnailPath = path.join(__dirname, 'thumbnails', thumbnailFilename);
      
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      if (fs.existsSync(thumbnailPath)) {
        fs.unlinkSync(thumbnailPath);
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