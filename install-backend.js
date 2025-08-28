#!/usr/bin/env node

/**
 * Script d'installation automatique du Backend GestionPro
 * Usage: node install-backend.js
 */

const { spawn, exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function question(query) {
  return new Promise(resolve => rl.question(query, resolve));
}

function runCommand(command, cwd = process.cwd()) {
  return new Promise((resolve, reject) => {
    console.log(`🔧 Exécution: ${command}`);
    
    const child = spawn(command, [], {
      shell: true,
      cwd,
      stdio: 'inherit'
    });

    child.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`Commande échouée avec le code ${code}`));
      }
    });

    child.on('error', (error) => {
      reject(error);
    });
  });
}

function checkCommand(command) {
  return new Promise((resolve) => {
    exec(`which ${command}`, (error) => {
      resolve(!error);
    });
  });
}

async function checkPrerequisites() {
  console.log('🔍 Vérification des prérequis...\n');

  const checks = [
    { name: 'Node.js', command: 'node', version: '--version' },
    { name: 'npm', command: 'npm', version: '--version' },
    { name: 'PostgreSQL', command: 'psql', version: '--version' }
  ];

  for (const check of checks) {
    const available = await checkCommand(check.command);
    if (available) {
      try {
        const version = await new Promise((resolve, reject) => {
          exec(`${check.command} ${check.version}`, (error, stdout) => {
            if (error) reject(error);
            else resolve(stdout.trim());
          });
        });
        console.log(`✅ ${check.name}: ${version}`);
      } catch (error) {
        console.log(`✅ ${check.name}: Installé`);
      }
    } else {
      console.log(`❌ ${check.name}: Non trouvé`);
      
      if (check.command === 'psql') {
        console.log('   💡 PostgreSQL est requis. Installez-le ou utilisez Railway.');
      } else {
        console.log(`   💡 Veuillez installer ${check.name}`);
        process.exit(1);
      }
    }
  }

  console.log('');
}

async function setupDatabase() {
  console.log('🗄️ Configuration de la base de données...\n');

  const dbChoice = await question(`Choisissez votre base de données:
1. PostgreSQL Local
2. Railway PostgreSQL
3. Autre (URL personnalisée)

Votre choix (1-3): `);

  let databaseUrl = '';

  switch (dbChoice.trim()) {
    case '1':
      console.log('\n📝 Configuration PostgreSQL Local:');
      const host = await question('Host (localhost): ') || 'localhost';
      const port = await question('Port (5432): ') || '5432';
      const database = await question('Nom de la base (gestionpro_web): ') || 'gestionpro_web';
      const username = await question('Utilisateur (postgres): ') || 'postgres';
      const password = await question('Mot de passe: ');
      
      databaseUrl = `postgresql://${username}:${password}@${host}:${port}/${database}`;
      break;

    case '2':
      console.log('\n🚄 Configuration Railway:');
      console.log('1. Créez un projet sur railway.app');
      console.log('2. Ajoutez un service PostgreSQL');
      console.log('3. Copiez l\'URL de connexion');
      databaseUrl = await question('\nURL de connexion Railway: ');
      break;

    case '3':
      databaseUrl = await question('\nURL de connexion personnalisée: ');
      break;

    default:
      console.log('❌ Choix invalide');
      process.exit(1);
  }

  // Créer le fichier .env
  const envContent = `# Base de données
DATABASE_URL="${databaseUrl}"

# JWT Configuration
JWT_SECRET="gestionpro-super-secret-jwt-key-change-in-production-2024"
JWT_EXPIRES_IN="7d"

# Serveur Configuration
PORT=3000
NODE_ENV="development"

# CORS Configuration
FRONTEND_URL="http://localhost:5173"
ALLOWED_ORIGINS="http://localhost:5173,http://localhost:3000"

# Upload Configuration
UPLOAD_MAX_SIZE="10mb"
UPLOAD_PATH="./uploads"

# Logs Configuration
LOG_LEVEL="info"

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
`;

  const backendDir = path.join(__dirname, 'backend');
  const envPath = path.join(backendDir, '.env');
  
  fs.writeFileSync(envPath, envContent);
  console.log('✅ Fichier .env créé');

  return databaseUrl;
}

async function installDependencies() {
  console.log('\n📦 Installation des dépendances...\n');
  
  const backendDir = path.join(__dirname, 'backend');
  
  if (!fs.existsSync(backendDir)) {
    console.log('❌ Dossier backend non trouvé');
    process.exit(1);
  }

  await runCommand('npm install', backendDir);
  console.log('✅ Dépendances installées');
}

async function setupPrisma() {
  console.log('\n🔧 Configuration de Prisma...\n');
  
  const backendDir = path.join(__dirname, 'backend');

  try {
    // Générer le client Prisma
    await runCommand('npm run db:generate', backendDir);
    console.log('✅ Client Prisma généré');

    // Appliquer les migrations
    await runCommand('npm run db:migrate:dev', backendDir);
    console.log('✅ Migrations appliquées');

    // Peupler avec des données de test
    const seedChoice = await question('\nVoulez-vous peupler la base avec des données de test ? (y/N): ');
    
    if (seedChoice.toLowerCase() === 'y' || seedChoice.toLowerCase() === 'yes') {
      await runCommand('npm run db:seed', backendDir);
      console.log('✅ Données de test ajoutées');
      
      console.log('\n🔐 Comptes de test créés:');
      console.log('   👤 Admin: admin / admin123');
      console.log('   👤 Vendeur: vendeur / vendeur123');
    }

  } catch (error) {
    console.log('❌ Erreur lors de la configuration Prisma:', error.message);
    console.log('\n💡 Solutions possibles:');
    console.log('   1. Vérifiez que PostgreSQL est démarré');
    console.log('   2. Vérifiez l\'URL de connexion dans .env');
    console.log('   3. Créez manuellement la base de données');
    
    const retryChoice = await question('\nVoulez-vous réessayer ? (y/N): ');
    if (retryChoice.toLowerCase() === 'y') {
      return await setupPrisma();
    } else {
      process.exit(1);
    }
  }
}

async function startServer() {
  console.log('\n🚀 Démarrage du serveur...\n');
  
  const startChoice = await question('Voulez-vous démarrer le serveur maintenant ? (Y/n): ');
  
  if (startChoice.toLowerCase() !== 'n' && startChoice.toLowerCase() !== 'no') {
    const backendDir = path.join(__dirname, 'backend');
    
    console.log('🌟 Serveur en cours de démarrage...');
    console.log('📍 URL: http://localhost:3000');
    console.log('🔍 Health Check: http://localhost:3000/health');
    console.log('📖 Documentation: backend/setup.md');
    console.log('\n⏹️ Appuyez sur Ctrl+C pour arrêter le serveur\n');
    
    try {
      await runCommand('npm run dev', backendDir);
    } catch (error) {
      console.log('\n⏹️ Serveur arrêté');
    }
  } else {
    console.log('\n📋 Pour démarrer le serveur plus tard:');
    console.log('   cd backend');
    console.log('   npm run dev');
  }
}

async function main() {
  console.log(`
🌟 Installation Backend GestionPro
===================================

Ce script va configurer automatiquement le backend de GestionPro.
`);

  try {
    await checkPrerequisites();
    await setupDatabase();
    await installDependencies();
    await setupPrisma();
    
    console.log('\n🎉 Installation terminée avec succès !');
    console.log('\n📋 Prochaines étapes:');
    console.log('   1. Le backend est configuré et prêt');
    console.log('   2. Testez avec: node test-backend.js');
    console.log('   3. Consultez backend/setup.md pour plus d\'infos');
    console.log('   4. Développez le frontend React');

    await startServer();

  } catch (error) {
    console.error('\n❌ Erreur lors de l\'installation:', error.message);
    process.exit(1);
  } finally {
    rl.close();
  }
}

// Exécuter l'installation
if (require.main === module) {
  main();
}

module.exports = { main };
