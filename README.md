📖 Utilisation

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

## 🚀 Améliorations possibles

- Ajouter des catégories/tags
- Système de commentaires
- Statistiques de visionnage
- Sous-titres
- Playlists
- Notifications email pour nouvelles vidéos
- API REST complète
- Authentification utilisateurs (optionnel)

---

## 🐛 Dépannage

### L'upload ne fonctionne pas
- Vérifiez les permissions du dossier `videos/`
- Vérifiez la limite de taille (500MB)

### La vidéo ne se lit pas
- Assurez-vous que le format est supporté
- Pour les URLs externes, vérifiez qu'elles sont accessibles

### Port déjà utilisé
Changez le port dans `docker-compose.yml`:
```yaml
ports:
  - "8080:3000"  # Au lieu de 3000:3000
```

---

## 📞 Support

Cette application est prête pour la production avec Docker. Elle est:
- ✅ Légère (Node.js + SQLite)
- ✅ Simple à utiliser
- ✅ Sans authentification pour les utilisateurs
- ✅ Sécurisée pour l'administration
- ✅ Scalable pour 200+ utilisateurs

**Note importante**: Assurez-vous d'avoir suffisamment d'espace disque pour stocker vos vidéos de formation !