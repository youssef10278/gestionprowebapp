#!/usr/bin/env node

/**
 * Script de démarrage rapide pour GestionPro
 * Usage: node start.js
 */

const { spawn } = require('child_process');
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

function checkFileExists(filePath) {
  return fs.existsSync(filePath);
}

function startProcess(command, cwd, name) {
  return new Promise((resolve, reject) => {
    console.log(`🚀 Démarrage ${name}...`);
    
    const child = spawn(command, [], {
      shell: true,
      cwd,
      stdio: 'inherit'
    });

    child.on('close', (code) => {
      console.log(`⏹️ ${name} arrêté (code ${code})`);
      resolve(code);
    });

    child.on('error', (error) => {
      console.error(`❌ Erreur ${name}:`, error.message);
      reject(error);
    });

    // Retourner le processus pour pouvoir l'arrêter
    return child;
  });
}

async function checkBackendSetup() {
  const backendDir = path.join(__dirname, 'backend');
  const envFile = path.join(backendDir, '.env');
  const nodeModules = path.join(backendDir, 'node_modules');

  if (!checkFileExists(backendDir)) {
    console.log('❌ Dossier backend non trouvé');
    return false;
  }

  if (!checkFileExists(envFile)) {
    console.log('⚠️ Fichier .env manquant dans backend/');
    console.log('💡 Lancez: node install-backend.js');
    return false;
  }

  if (!checkFileExists(nodeModules)) {
    console.log('⚠️ Dépendances backend non installées');
    console.log('💡 Lancez: cd backend && npm install');
    return false;
  }

  return true;
}

async function checkFrontendSetup() {
  const frontendDir = path.join(__dirname, 'frontend');
  const nodeModules = path.join(frontendDir, 'node_modules');

  if (!checkFileExists(frontendDir)) {
    console.log('ℹ️ Frontend pas encore créé');
    return false;
  }

  if (!checkFileExists(nodeModules)) {
    console.log('⚠️ Dépendances frontend non installées');
    console.log('💡 Lancez: cd frontend && npm install');
    return false;
  }

  return true;
}

async function main() {
  console.log(`
🌟 GestionPro - Démarrage Rapide
================================
`);

  // Vérifier le setup du backend
  console.log('🔍 Vérification du backend...');
  const backendReady = await checkBackendSetup();
  
  if (!backendReady) {
    const setupChoice = await question('\nVoulez-vous configurer le backend maintenant ? (Y/n): ');
    
    if (setupChoice.toLowerCase() !== 'n' && setupChoice.toLowerCase() !== 'no') {
      console.log('\n🔧 Lancement de l\'installation du backend...');
      rl.close();
      
      // Lancer le script d'installation
      const { main: installMain } = require('./install-backend.js');
      await installMain();
      return;
    } else {
      console.log('\n❌ Backend non configuré. Impossible de continuer.');
      rl.close();
      return;
    }
  }

  console.log('✅ Backend configuré');

  // Vérifier le setup du frontend
  console.log('🔍 Vérification du frontend...');
  const frontendReady = await checkFrontendSetup();
  
  if (frontendReady) {
    console.log('✅ Frontend configuré');
  } else {
    console.log('ℹ️ Frontend pas encore disponible');
  }

  // Options de démarrage
  console.log('\n📋 Options de démarrage:');
  console.log('1. Backend seulement');
  if (frontendReady) {
    console.log('2. Frontend seulement');
    console.log('3. Backend + Frontend');
  }
  console.log('4. Test du backend');
  console.log('5. Quitter');

  const choice = await question('\nVotre choix: ');

  switch (choice.trim()) {
    case '1':
      console.log('\n🚀 Démarrage du backend...');
      console.log('📍 URL: http://localhost:3000');
      console.log('🔍 Health: http://localhost:3000/health');
      console.log('📖 API Docs: backend/setup.md');
      console.log('\n⏹️ Appuyez sur Ctrl+C pour arrêter\n');
      
      rl.close();
      await startProcess('npm run dev', path.join(__dirname, 'backend'), 'Backend');
      break;

    case '2':
      if (frontendReady) {
        console.log('\n🚀 Démarrage du frontend...');
        console.log('📍 URL: http://localhost:5173');
        console.log('\n⏹️ Appuyez sur Ctrl+C pour arrêter\n');
        
        rl.close();
        await startProcess('npm run dev', path.join(__dirname, 'frontend'), 'Frontend');
      } else {
        console.log('❌ Frontend non disponible');
      }
      break;

    case '3':
      if (frontendReady) {
        console.log('\n🚀 Démarrage Backend + Frontend...');
        console.log('📍 Backend: http://localhost:3000');
        console.log('📍 Frontend: http://localhost:5173');
        console.log('\n⏹️ Appuyez sur Ctrl+C pour arrêter\n');
        
        rl.close();
        
        // Démarrer les deux processus en parallèle
        const backendProcess = spawn('npm run dev', [], {
          shell: true,
          cwd: path.join(__dirname, 'backend'),
          stdio: 'inherit'
        });

        const frontendProcess = spawn('npm run dev', [], {
          shell: true,
          cwd: path.join(__dirname, 'frontend'),
          stdio: 'inherit'
        });

        // Gérer l'arrêt propre
        process.on('SIGINT', () => {
          console.log('\n⏹️ Arrêt des services...');
          backendProcess.kill();
          frontendProcess.kill();
          process.exit(0);
        });

        // Attendre que l'un des processus se termine
        await Promise.race([
          new Promise(resolve => backendProcess.on('close', resolve)),
          new Promise(resolve => frontendProcess.on('close', resolve))
        ]);

      } else {
        console.log('❌ Frontend non disponible');
      }
      break;

    case '4':
      console.log('\n🧪 Test du backend...');
      rl.close();
      
      const { runTests } = require('./test-backend.js');
      await runTests();
      break;

    case '5':
      console.log('\n👋 Au revoir !');
      rl.close();
      break;

    default:
      console.log('❌ Choix invalide');
      rl.close();
      break;
  }
}

// Gestion propre de l'arrêt
process.on('SIGINT', () => {
  console.log('\n⏹️ Arrêt du script...');
  rl.close();
  process.exit(0);
});

// Exécuter le script
if (require.main === module) {
  main().catch((error) => {
    console.error('❌ Erreur:', error.message);
    rl.close();
    process.exit(1);
  });
}

module.exports = { main };
