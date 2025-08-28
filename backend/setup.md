# 🚀 Setup Backend GestionPro

## 📋 Prérequis

- Node.js 18+ installé
- PostgreSQL installé et en cours d'exécution
- Git installé

## 🛠️ Installation

### 1. Installer les dépendances

```bash
cd backend
npm install
```

### 2. Configuration de la base de données

#### Option A: PostgreSQL Local

1. Créer une base de données PostgreSQL :
```sql
CREATE DATABASE gestionpro_web;
CREATE USER gestionpro WITH PASSWORD 'password';
GRANT ALL PRIVILEGES ON DATABASE gestionpro_web TO gestionpro;
```

2. Modifier le fichier `.env` avec vos paramètres :
```env
DATABASE_URL="postgresql://gestionpro:password@localhost:5432/gestionpro_web"
```

#### Option B: Railway PostgreSQL (Développement)

1. Créer un projet Railway
2. Ajouter un service PostgreSQL
3. Copier l'URL de connexion dans `.env`

### 3. Initialiser la base de données

```bash
# Générer le client Prisma
npm run db:generate

# Appliquer les migrations
npm run db:migrate:dev

# Peupler avec des données de test
npm run db:seed
```

### 4. Démarrer le serveur

```bash
# Mode développement avec rechargement automatique
npm run dev

# Mode production
npm run build
npm start
```

## 🧪 Test de l'API

### Health Check
```bash
curl http://localhost:3000/health
```

### Authentification
```bash
# Login avec les comptes de test
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username": "admin", "password": "admin123"}'

# Ou
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username": "vendeur", "password": "vendeur123"}'
```

### Test des endpoints protégés
```bash
# Récupérer les produits (remplacer TOKEN par le JWT reçu)
curl -X GET http://localhost:3000/api/products \
  -H "Authorization: Bearer TOKEN"

# Récupérer les clients
curl -X GET http://localhost:3000/api/clients \
  -H "Authorization: Bearer TOKEN"

# Statistiques du dashboard
curl -X GET http://localhost:3000/api/dashboard/stats \
  -H "Authorization: Bearer TOKEN"
```

## 📊 Données de Test

Après le seeding, vous aurez :

### Utilisateurs
- **admin** / **admin123** (Propriétaire)
- **vendeur** / **vendeur123** (Vendeur)

### Produits
- 8 produits dans différentes catégories
- Stocks variés avec alertes configurées

### Clients
- 5 clients avec différents soldes crédit
- Informations complètes (téléphone, adresse, ICE)

### Ventes
- 2 ventes d'exemple avec articles
- Mouvements de stock automatiques

## 🔧 Scripts Disponibles

```bash
# Développement
npm run dev              # Démarrer en mode développement
npm run build           # Compiler TypeScript
npm start              # Démarrer en mode production

# Base de données
npm run db:generate    # Générer le client Prisma
npm run db:migrate:dev # Appliquer les migrations (dev)
npm run db:migrate     # Appliquer les migrations (prod)
npm run db:studio      # Ouvrir Prisma Studio
npm run db:seed        # Peupler avec des données de test

# Qualité du code
npm run lint           # Vérifier le code avec ESLint
npm run lint:fix       # Corriger automatiquement les erreurs
npm test              # Lancer les tests (à implémenter)
```

## 🌐 Endpoints API

### Authentification
- `POST /api/auth/login` - Connexion
- `POST /api/auth/register` - Inscription (propriétaires)
- `POST /api/auth/verify` - Vérifier un token
- `POST /api/auth/refresh` - Renouveler un token

### Utilisateurs
- `GET /api/users` - Liste des utilisateurs (propriétaires)
- `GET /api/users/me` - Profil utilisateur
- `POST /api/users` - Créer un utilisateur (propriétaires)
- `PUT /api/users/:id` - Modifier un utilisateur
- `DELETE /api/users/:id` - Supprimer un utilisateur

### Produits
- `GET /api/products` - Liste des produits (pagination, recherche)
- `GET /api/products/categories` - Liste des catégories
- `GET /api/products/low-stock` - Produits en rupture
- `GET /api/products/:id` - Détails d'un produit
- `POST /api/products` - Créer un produit
- `PUT /api/products/:id` - Modifier un produit
- `DELETE /api/products/:id` - Supprimer un produit
- `POST /api/products/:id/adjust-stock` - Ajuster le stock

### Clients
- `GET /api/clients` - Liste des clients
- `GET /api/clients/debtors` - Clients avec dettes
- `GET /api/clients/:id` - Détails d'un client
- `POST /api/clients` - Créer un client
- `PUT /api/clients/:id` - Modifier un client
- `DELETE /api/clients/:id` - Supprimer un client

### Ventes
- `GET /api/sales` - Liste des ventes
- `GET /api/sales/stats` - Statistiques des ventes
- `GET /api/sales/:id` - Détails d'une vente
- `POST /api/sales` - Créer une vente
- `GET /api/sales/ticket/:ticketNumber` - Recherche par ticket

### Dashboard
- `GET /api/dashboard/stats` - Statistiques principales
- `GET /api/dashboard/top-products` - Produits top
- `GET /api/dashboard/sales-chart` - Données graphiques
- `GET /api/dashboard/recent-activities` - Activités récentes

### Factures
- `GET /api/invoices` - Liste des factures
- `GET /api/invoices/next-number` - Prochain numéro
- `POST /api/invoices` - Créer une facture
- `PUT /api/invoices/:id` - Modifier une facture
- `DELETE /api/invoices/:id` - Supprimer une facture

### Devis
- `GET /api/quotes` - Liste des devis
- `POST /api/quotes` - Créer un devis
- `PUT /api/quotes/:id/status` - Changer le statut
- `POST /api/quotes/:id/convert-to-sale` - Convertir en vente

### Dépenses
- `GET /api/expenses` - Liste des dépenses
- `POST /api/expenses` - Créer une dépense
- `PUT /api/expenses/:id/status` - Approuver/rejeter

### Paramètres
- `GET /api/settings` - Tous les paramètres
- `POST /api/settings` - Mettre à jour les paramètres
- `GET /api/settings/company/info` - Infos entreprise
- `GET /api/settings/pos/config` - Config caisse

## 🚨 Dépannage

### Erreur de connexion à la base
1. Vérifier que PostgreSQL est démarré
2. Vérifier les paramètres dans `.env`
3. Tester la connexion : `npm run db:studio`

### Erreur de migration
1. Supprimer le dossier `prisma/migrations`
2. Relancer : `npm run db:migrate:dev`

### Port déjà utilisé
1. Changer le port dans `.env` : `PORT=3001`
2. Ou arrêter le processus : `lsof -ti:3000 | xargs kill`

## 📝 Logs

Les logs sont affichés dans la console en développement et sauvegardés dans `logs/` en production.

Niveaux de log :
- `error` : Erreurs critiques
- `warn` : Avertissements
- `info` : Informations générales
- `http` : Requêtes HTTP
- `debug` : Informations de débogage
