import React, { useState, useEffect } from 'react';
import { Play, Upload, Trash2, Lock, LogOut, Eye } from 'lucide-react';

export default function VideoTrainingPlatform() {
  const [videos, setVideos] = useState([]);
  const [selectedVideo, setSelectedVideo] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Charger les vidéos depuis le stockage
  useEffect(() => {
    loadVideos();
  }, []);

  const loadVideos = async () => {
    try {
      const stored = await window.storage.list('video:');
      if (stored && stored.keys) {
        const videoData = await Promise.all(
          stored.keys.map(async (key) => {
            try {
              const result = await window.storage.get(key);
              return result ? JSON.parse(result.value) : null;
            } catch {
              return null;
            }
          })
        );
        setVideos(videoData.filter(v => v !== null).sort((a, b) => b.uploadedAt - a.uploadedAt));
      }
    } catch (error) {
      console.log('Chargement initial des vidéos');
    }
  };

  const handleAdminLogin = () => {
    if (adminPassword === 'admin123') {
      setIsAdmin(true);
      setShowAdminLogin(false);
      setAdminPassword('');
    } else {
      alert('Mot de passe incorrect');
    }
  };

  const handleUpload = async () => {
    const title = prompt('Titre de la vidéo:');
    if (!title) return;

    const description = prompt('Description (optionnelle):');
    const videoUrl = prompt('URL de la vidéo (YouTube, Vimeo, lien direct MP4):');
    
    if (!videoUrl) return;

    const newVideo = {
      id: Date.now().toString(),
      title,
      description: description || '',
      url: videoUrl,
      uploadedAt: Date.now(),
      views: 0
    };

    try {
      await window.storage.set(`video:${newVideo.id}`, JSON.stringify(newVideo));
      await loadVideos();
      alert('Vidéo ajoutée avec succès !');
    } catch (error) {
      alert('Erreur lors de l\'ajout de la vidéo');
    }
  };

  const handleDelete = async (videoId) => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer cette vidéo ?')) return;

    try {
      await window.storage.delete(`video:${videoId}`);
      await loadVideos();
      if (selectedVideo?.id === videoId) {
        setSelectedVideo(null);
      }
      alert('Vidéo supprimée avec succès !');
    } catch (error) {
      alert('Erreur lors de la suppression');
    }
  };

  const handleVideoClick = async (video) => {
    setSelectedVideo(video);
    
    // Incrémenter les vues
    const updatedVideo = { ...video, views: (video.views || 0) + 1 };
    try {
      await window.storage.set(`video:${video.id}`, JSON.stringify(updatedVideo));
      await loadVideos();
    } catch (error) {
      console.log('Erreur mise à jour vues');
    }
  };

  const getEmbedUrl = (url) => {
    // YouTube
    if (url.includes('youtube.com') || url.includes('youtu.be')) {
      const videoId = url.includes('youtu.be') 
        ? url.split('youtu.be/')[1]?.split('?')[0]
        : url.split('v=')[1]?.split('&')[0];
      return `https://www.youtube.com/embed/${videoId}`;
    }
    
    // Vimeo
    if (url.includes('vimeo.com')) {
      const videoId = url.split('vimeo.com/')[1]?.split('?')[0];
      return `https://player.vimeo.com/video/${videoId}`;
    }
    
    // Lien direct
    return url;
  };

  const isDirectVideo = (url) => {
    return url.endsWith('.mp4') || url.endsWith('.webm') || url.endsWith('.ogg');
  };

  const filteredVideos = videos.filter(video =>
    video.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    video.description.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-blue-900 to-gray-900">
      {/* Header */}
      <header className="bg-black bg-opacity-50 backdrop-blur-sm border-b border-gray-700">
        <div className="max-w-7xl mx-auto px-4 py-4 flex justify-between items-center">
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Play className="text-blue-400" size={32} />
            Formation Vidéos
          </h1>
          
          <div className="flex gap-2">
            {!isAdmin ? (
              <button
                onClick={() => setShowAdminLogin(true)}
                className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg flex items-center gap-2 transition"
              >
                <Lock size={18} />
                Admin
              </button>
            ) : (
              <>
                <button
                  onClick={handleUpload}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg flex items-center gap-2 transition"
                >
                  <Upload size={18} />
                  Ajouter
                </button>
                <button
                  onClick={() => setIsAdmin(false)}
                  className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg flex items-center gap-2 transition"
                >
                  <LogOut size={18} />
                  Quitter
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Admin Login Modal */}
      {showAdminLogin && (
        <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50 p-4">
          <div className="bg-gray-800 rounded-lg p-6 max-w-md w-full">
            <h2 className="text-xl font-bold text-white mb-4">Connexion Admin</h2>
            <input
              type="password"
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleAdminLogin()}
              placeholder="Mot de passe"
              className="w-full px-4 py-2 bg-gray-700 text-white rounded-lg mb-4 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <div className="flex gap-2">
              <button
                onClick={handleAdminLogin}
                className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition"
              >
                Connexion
              </button>
              <button
                onClick={() => {
                  setShowAdminLogin(false);
                  setAdminPassword('');
                }}
                className="flex-1 px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg transition"
              >
                Annuler
              </button>
            </div>
            <p className="text-gray-400 text-sm mt-3">Mot de passe par défaut: admin123</p>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-8">
        {selectedVideo ? (
          /* Video Player */
          <div className="space-y-4">
            <button
              onClick={() => setSelectedVideo(null)}
              className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg transition"
            >
              ← Retour
            </button>
            
            <div className="bg-gray-800 rounded-lg overflow-hidden">
              <div className="aspect-video bg-black">
                {isDirectVideo(selectedVideo.url) ? (
                  <video
                    controls
                    className="w-full h-full"
                    src={selectedVideo.url}
                  >
                    Votre navigateur ne supporte pas la vidéo.
                  </video>
                ) : (
                  <iframe
                    src={getEmbedUrl(selectedVideo.url)}
                    className="w-full h-full"
                    allowFullScreen
                    title={selectedVideo.title}
                  />
                )}
              </div>
              
              <div className="p-6">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h2 className="text-2xl font-bold text-white mb-2">{selectedVideo.title}</h2>
                    <p className="text-gray-400 flex items-center gap-2">
                      <Eye size={16} />
                      {selectedVideo.views || 0} vues
                    </p>
                  </div>
                  {isAdmin && (
                    <button
                      onClick={() => handleDelete(selectedVideo.id)}
                      className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg flex items-center gap-2 transition"
                    >
                      <Trash2 size={18} />
                      Supprimer
                    </button>
                  )}
                </div>
                
                {selectedVideo.description && (
                  <div className="border-t border-gray-700 pt-4">
                    <h3 className="text-white font-semibold mb-2">Description</h3>
                    <p className="text-gray-300 whitespace-pre-wrap">{selectedVideo.description}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Video Grid */
          <div className="space-y-6">
            {/* Search */}
            <div className="max-w-xl">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Rechercher une vidéo..."
                className="w-full px-4 py-3 bg-gray-800 text-white rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {filteredVideos.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-gray-400 text-lg">
                  {videos.length === 0 
                    ? 'Aucune vidéo disponible. Connectez-vous en tant qu\'admin pour en ajouter.'
                    : 'Aucune vidéo ne correspond à votre recherche.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredVideos.map((video) => (
                  <div
                    key={video.id}
                    onClick={() => handleVideoClick(video)}
                    className="bg-gray-800 rounded-lg overflow-hidden cursor-pointer transform hover:scale-105 transition-all hover:shadow-2xl hover:shadow-blue-500/30"
                  >
                    <div className="aspect-video bg-gradient-to-br from-blue-900 to-gray-900 flex items-center justify-center">
                      <Play size={48} className="text-white opacity-75" />
                    </div>
                    <div className="p-4">
                      <h3 className="text-white font-semibold mb-2 line-clamp-2">{video.title}</h3>
                      {video.description && (
                        <p className="text-gray-400 text-sm line-clamp-2 mb-2">{video.description}</p>
                      )}
                      <div className="flex items-center justify-between text-gray-500 text-sm">
                        <span className="flex items-center gap-1">
                          <Eye size={14} />
                          {video.views || 0}
                        </span>
                        <span>{new Date(video.uploadedAt).toLocaleDateString('fr-FR')}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}