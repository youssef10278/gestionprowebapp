# 🚀 Guide de Démarrage Rapide - GestionPro Web

## ⚡ Installation en 2 minutes

### 1. Cloner le projet
```bash
git clone <repo-url>
cd gestionpro-web
```

### 2. Installation automatique
```bash
node install-backend.js
```

### 3. Démarrer l'application
```bash
node start.js
```

C'est tout ! 🎉

## 🔐 Comptes de Test

Après l'installation, vous pouvez vous connecter avec :

- **Propriétaire** : `admin` / `admin123`
- **Vendeur** : `vendeur` / `vendeur123`

## 📍 URLs Importantes

- **Backend API** : http://localhost:3000
- **Health Check** : http://localhost:3000/health
- **Frontend** : http://localhost:5173 *(à venir)*

## 🧪 Tester l'API

```bash
# Test automatique complet
node test-backend.js

# Test manuel avec curl
curl http://localhost:3000/health
```

## 📋 Commandes Utiles

```bash
# Démarrage rapide
npm start                    # Interface de démarrage

# Backend seulement
npm run dev:backend         # Démarrer le backend

# Tests et maintenance
npm run test-backend        # Tester l'API
npm run migrate            # Migrer depuis SQLite existant

# Installation manuelle
cd backend
npm install
npm run db:generate
npm run db:migrate:dev
npm run db:seed
npm run dev
```

## 🔧 Configuration

### Base de Données

Le script d'installation vous propose :

1. **PostgreSQL Local** - Pour le développement local
2. **Railway PostgreSQL** - Pour un setup cloud rapide
3. **URL Personnalisée** - Pour d'autres providers

### Variables d'Environnement

Le fichier `.env` est créé automatiquement avec :

```env
DATABASE_URL="postgresql://..."
JWT_SECRET="..."
PORT=3000
NODE_ENV="development"
FRONTEND_URL="http://localhost:5173"
```

## 🚨 Dépannage

### Erreur de connexion à la base
```bash
# Vérifier PostgreSQL
pg_isready

# Tester la connexion
cd backend && npm run db:studio
```

### Port déjà utilisé
```bash
# Changer le port dans backend/.env
PORT=3001

# Ou arrêter le processus
lsof -ti:3000 | xargs kill
```

### Réinstaller complètement
```bash
# Nettoyer
rm -rf backend/node_modules
rm backend/.env

# Réinstaller
node install-backend.js
```

## 📖 Documentation Complète

- **Backend** : [backend/setup.md](backend/setup.md)
- **API** : [README.md](README.md)
- **Migration** : [scripts/migrate-sqlite-to-postgres.ts](scripts/migrate-sqlite-to-postgres.ts)

## 🎯 Prochaines Étapes

1. ✅ Backend fonctionnel
2. 🔄 Frontend React (en cours)
3. 🚄 Déploiement Railway
4. 📱 PWA et mobile

## 💡 Conseils

- Utilisez `node start.js` pour une interface conviviale
- Consultez les logs pour diagnostiquer les problèmes
- Le backend inclut des données de test complètes
- L'API est documentée avec des exemples curl

## 🆘 Support

En cas de problème :

1. Vérifiez les prérequis (Node.js 18+, PostgreSQL)
2. Consultez les logs d'erreur
3. Testez avec `node test-backend.js`
4. Relancez l'installation si nécessaire

---

**Bon développement ! 🚀**
