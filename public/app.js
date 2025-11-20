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
        <div class="video-card" data-video-id="${video.id}">
            <div class="video-thumbnail" onclick="playVideo(${video.id})">
                ${getThumbnail(video)}
                <div class="play-overlay">
                    <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2">
                    <polygon points="5 3 19 12 5 21 5 3"></polygon>
                    </svg>
                </div>
            </div>
            <div class="video-card-info">
                <div onclick="playVideo(${video.id})" style="cursor: pointer;">
                    <div class="video-card-title">${escapeHtml(video.title)}</div>
                    ${video.description ? `<div class="video-card-description">${escapeHtml(video.description)}</div>` : ''}
                    <div class="video-card-meta">
                        <span>${video.views || 0} vues</span>
                        <span>${formatDate(video.uploaded_at)}</span>
                    </div>
                </div>
                ${isAdmin ? `
                    <button class="btn-delete-small" onclick="deleteVideoFromGrid(${video.id}, event)" title="Supprimer cette vidéo">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="3 6 5 6 21 6"></polyline>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                        </svg>
                    </button>
                ` : ''}
            </div>
        </div>
    `).join('');
}

// Générer thumbnail pour la vidéo
function getThumbnail(video) {
    if (video.filename === 'external') {
        const url = video.url;
        
        // YouTube
        if (url.includes('youtube.com') || url.includes('youtu.be')) {
            const videoId = url.includes('youtu.be') 
                ? url.split('youtu.be/')[1]?.split('?')[0]
                : url.split('v=')[1]?.split('&')[0];
            return `<img src="https://img.youtube.com/vi/${videoId}/maxresdefault.jpg" 
                         onerror="this.src='https://img.youtube.com/vi/${videoId}/hqdefault.jpg'" 
                         alt="${escapeHtml(video.title)}">`;
        }
        
        // Vimeo - pas de thumbnail direct
        if (url.includes('vimeo.com')) {
            return '';
        }
    } else {
        // Vidéos locales - afficher le thumbnail généré
        const thumbnailFilename = video.filename.replace(/\.[^/.]+$/, '') + '.jpg';
        return `<img src="${API_URL}/thumbnails/${thumbnailFilename}" 
                     onerror="this.style.display='none'" 
                     alt="${escapeHtml(video.title)}">`;
    }
    
    return '';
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
    try {
        await fetch(`${API_URL}/api/videos/${videoId}/view`, { method: 'POST' });
    } catch (err) {
        console.log('Erreur incrémentation vues');
    }

    // Afficher la vidéo
    if (video.filename === 'external') {
        elements.player.style.display = 'none';
        elements.externalPlayer.style.display = 'block';
        elements.externalPlayer.innerHTML = getEmbedCode(video.url);
    } else {
        elements.externalPlayer.style.display = 'none';
        elements.player.style.display = 'block';
        
        // Arrêter la vidéo précédente
        elements.player.pause();
        elements.player.src = '';
        
        // Charger la nouvelle vidéo
        const videoUrl = `${API_URL}/videos/${video.filename}`;
        console.log('Chargement vidéo:', videoUrl);
        
        elements.player.src = videoUrl;
        elements.player.load();
        
        // Démarrer la lecture automatiquement
        elements.player.play().catch(err => {
            console.log('Lecture automatique bloquée:', err);
        });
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
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <!-- Flèche vers le haut -->
                <path d="M12 19V5"></path>
                <path d="M5 12l7-7 7 7"></path>
                <!-- Barre horizontale en bas -->
                <line x1="5" y1="19" x2="19" y2="19"></line>
                </svg>

                Upload Vidéo
            `;
            elements.adminPanel.classList.add('active');
            loadVideos(); // Recharger pour afficher les boutons de suppression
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

// Supprimer vidéo depuis le lecteur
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

// Supprimer vidéo depuis la grille
async function deleteVideoFromGrid(videoId, event) {
    event.stopPropagation(); // Empêcher l'ouverture de la vidéo
    
    const video = videos.find(v => v.id === videoId);
    if (!video || !confirm(`Êtes-vous sûr de vouloir supprimer "${video.title}" ?`)) {
        return;
    }
    
    try {
        const response = await fetch(`${API_URL}/api/videos/${videoId}`, {
            method: 'DELETE',
            headers: {
                'X-Admin-Password': adminPassword
            }
        });
        
        if (response.ok) {
            // Animation de suppression
            const card = document.querySelector(`[data-video-id="${videoId}"]`);
            if (card) {
                card.style.opacity = '0';
                card.style.transform = 'scale(0.8)';
                setTimeout(() => loadVideos(), 300);
            } else {
                loadVideos();
            }
        } else {
            alert('Erreur lors de la suppression');
        }
    } catch (error) {
        alert('Erreur réseau');
    }
}

// Rendre la fonction globale pour onclick
window.deleteVideoFromGrid = deleteVideoFromGrid;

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