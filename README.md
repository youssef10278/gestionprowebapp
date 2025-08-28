# 🌐 GestionPro Web - Application de Gestion Commerciale

## 📋 Description

Version web moderne de GestionPro, une application de gestion commerciale complète développée avec React.js et Node.js, déployable sur Railway.

## 🏗️ Architecture

```
gestionpro-web/
├── 📁 frontend/                 # Application React + TypeScript
│   ├── src/
│   │   ├── components/          # Composants réutilisables
│   │   ├── pages/              # Pages de l'application
│   │   ├── services/           # Services API
│   │   ├── hooks/              # Hooks personnalisés
│   │   ├── types/              # Types TypeScript
│   │   └── utils/              # Utilitaires
│   ├── public/
│   └── package.json
├── 📁 backend/                  # API Node.js + Express
│   ├── src/
│   │   ├── controllers/        # Contrôleurs API
│   │   ├── services/           # Services métier
│   │   ├── models/             # Modèles Prisma
│   │   ├── middleware/         # Middlewares
│   │   └── routes/             # Routes API
│   ├── prisma/                 # Schéma base de données
│   └── package.json
├── 📁 shared/                   # Types partagés
└── 📁 scripts/                  # Scripts de migration
```

## 🚀 Technologies

### Frontend
- **React 18** avec TypeScript
- **Vite** pour le build
- **Tailwind CSS** pour le styling
- **React Query** pour la gestion des données
- **Zustand** pour l'état global
- **React Router** pour la navigation

### Backend
- **Node.js** avec Express
- **TypeScript** pour la sécurité des types
- **Prisma** comme ORM
- **PostgreSQL** comme base de données
- **JWT** pour l'authentification
- **bcryptjs** pour le hachage des mots de passe

### Infrastructure
- **Railway** pour le déploiement
- **PostgreSQL Railway** pour la base de données
- **Redis Railway** pour le cache
- **Docker** pour la containerisation

## 🎯 Fonctionnalités

### 💰 Caisse & Ventes
- Interface de caisse moderne et responsive
- Scanner de codes-barres (via caméra web)
- Gestion multi-paiements
- Mode hors-ligne avec synchronisation

### 👥 Gestion Clients
- CRUD complet des clients
- Suivi des crédits en temps réel
- Validation anti-doublons
- Historique des transactions

### 📦 Gestion Produits
- Catalogue produits avec images
- Gestion des stocks par lots
- Alertes de rupture
- Catégories dynamiques

### 📊 Dashboard & Analytics
- KPIs en temps réel
- Graphiques interactifs
- Rapports personnalisables
- Export Excel/PDF

### 🧾 Facturation
- Système TVA complet
- Génération PDF automatique
- Numérotation automatique
- Conformité fiscale

## 🚀 Installation Rapide

### Option 1: Installation Automatique (Recommandée)
```bash
# Cloner le repository
git clone <repo-url>
cd gestionpro-web

# Installation automatique du backend
node install-backend.js

# Test du backend
node test-backend.js
```

### Option 2: Installation Manuelle

#### Prérequis
- Node.js 18+
- PostgreSQL (ou Railway)
- Git

#### Backend
```bash
cd backend
npm install
cp .env.example .env
# Éditer .env avec vos configurations
npm run db:generate
npm run db:migrate:dev
npm run db:seed
npm run dev
```

#### Frontend (À venir)
```bash
cd frontend
npm install
npm run dev
```

### Migration des Données Existantes
```bash
# Migrer depuis SQLite existant
cd scripts
npm install
node migrate-sqlite-to-postgres.js
```

## 🚄 Déploiement Railway

### Configuration
```bash
# Installer Railway CLI
npm install -g @railway/cli

# Login et déploiement
railway login
railway link
railway up
```

### Variables d'Environnement Railway
```
# Backend
DATABASE_URL=postgresql://...
JWT_SECRET=your-secret-key
FRONTEND_URL=https://your-frontend.railway.app
NODE_ENV=production

# Frontend
VITE_API_URL=https://your-backend.railway.app
VITE_APP_NAME=GestionPro Web
```

## 📈 Roadmap

- [x] Migration architecture Electron → Web
- [x] Setup backend API avec Prisma
- [x] Interface React moderne
- [x] Authentification JWT
- [ ] PWA avec mode offline
- [ ] Notifications push
- [ ] API mobile
- [ ] Multi-tenant

## 🤝 Contribution

Ce projet est en développement actif. Les contributions sont les bienvenues !

## 📄 Licence

Propriétaire - Tous droits réservés

---

**Version**: 1.0.0  
**Développé avec** ❤️ **pour les entreprises modernes**
