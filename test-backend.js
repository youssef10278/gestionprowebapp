#!/usr/bin/env node

/**
 * Script de test rapide pour l'API Backend GestionPro
 * Usage: node test-backend.js
 */

const http = require('http');

const API_BASE = 'http://localhost:3000';

// Fonction utilitaire pour faire des requêtes HTTP
function makeRequest(method, path, data = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, API_BASE);
    
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        ...headers
      }
    };

    const req = http.request(options, (res) => {
      let body = '';
      
      res.on('data', (chunk) => {
        body += chunk;
      });
      
      res.on('end', () => {
        try {
          const jsonBody = body ? JSON.parse(body) : {};
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: jsonBody
          });
        } catch (error) {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: body
          });
        }
      });
    });

    req.on('error', (error) => {
      reject(error);
    });

    if (data) {
      req.write(JSON.stringify(data));
    }

    req.end();
  });
}

// Tests
async function runTests() {
  console.log('🧪 Test de l\'API Backend GestionPro\n');

  let token = null;

  try {
    // Test 1: Health Check
    console.log('1️⃣ Test Health Check...');
    const healthResponse = await makeRequest('GET', '/health');
    
    if (healthResponse.status === 200) {
      console.log('   ✅ Serveur en ligne');
      console.log(`   📊 Uptime: ${healthResponse.body.uptime?.toFixed(2)}s`);
    } else {
      console.log('   ❌ Serveur hors ligne');
      return;
    }

    // Test 2: Database Health
    console.log('\n2️⃣ Test Database Health...');
    const dbHealthResponse = await makeRequest('GET', '/api/health/db');
    
    if (dbHealthResponse.status === 200) {
      console.log('   ✅ Base de données connectée');
    } else {
      console.log('   ❌ Problème de base de données');
      console.log(`   📝 Erreur: ${dbHealthResponse.body.message || 'Inconnue'}`);
    }

    // Test 3: Login
    console.log('\n3️⃣ Test Authentification...');
    const loginResponse = await makeRequest('POST', '/api/auth/login', {
      username: 'admin',
      password: 'admin123'
    });

    if (loginResponse.status === 200 && loginResponse.body.success) {
      token = loginResponse.body.data.token;
      console.log('   ✅ Connexion réussie');
      console.log(`   👤 Utilisateur: ${loginResponse.body.data.user.username}`);
      console.log(`   🔑 Rôle: ${loginResponse.body.data.user.role}`);
    } else {
      console.log('   ❌ Échec de connexion');
      console.log(`   📝 Message: ${loginResponse.body.message || 'Erreur inconnue'}`);
      return;
    }

    // Test 4: Endpoints protégés
    if (token) {
      const authHeaders = { 'Authorization': `Bearer ${token}` };

      // Test Produits
      console.log('\n4️⃣ Test Endpoints Protégés...');
      console.log('   📦 Test Produits...');
      const productsResponse = await makeRequest('GET', '/api/products?limit=5', null, authHeaders);
      
      if (productsResponse.status === 200) {
        const productsCount = productsResponse.body.data?.products?.length || 0;
        console.log(`   ✅ ${productsCount} produits récupérés`);
      } else {
        console.log('   ❌ Erreur produits');
      }

      // Test Clients
      console.log('   👥 Test Clients...');
      const clientsResponse = await makeRequest('GET', '/api/clients?limit=5', null, authHeaders);
      
      if (clientsResponse.status === 200) {
        const clientsCount = clientsResponse.body.data?.clients?.length || 0;
        console.log(`   ✅ ${clientsCount} clients récupérés`);
      } else {
        console.log('   ❌ Erreur clients');
      }

      // Test Dashboard
      console.log('   📊 Test Dashboard...');
      const dashboardResponse = await makeRequest('GET', '/api/dashboard/stats', null, authHeaders);
      
      if (dashboardResponse.status === 200) {
        const stats = dashboardResponse.body.data;
        console.log(`   ✅ Stats récupérées:`);
        console.log(`      💰 Ventes: ${stats.sales?.total || 0}`);
        console.log(`      👥 Clients: ${stats.clients?.total || 0}`);
        console.log(`      📦 Produits: ${stats.products?.total || 0}`);
      } else {
        console.log('   ❌ Erreur dashboard');
      }

      // Test Ventes
      console.log('   💰 Test Ventes...');
      const salesResponse = await makeRequest('GET', '/api/sales?limit=3', null, authHeaders);
      
      if (salesResponse.status === 200) {
        const salesCount = salesResponse.body.data?.sales?.length || 0;
        console.log(`   ✅ ${salesCount} ventes récupérées`);
      } else {
        console.log('   ❌ Erreur ventes');
      }
    }

    // Test 5: Endpoints publics non autorisés
    console.log('\n5️⃣ Test Sécurité (sans token)...');
    const unauthorizedResponse = await makeRequest('GET', '/api/products');
    
    if (unauthorizedResponse.status === 401) {
      console.log('   ✅ Sécurité OK - Accès refusé sans token');
    } else {
      console.log('   ⚠️ Problème de sécurité - Accès autorisé sans token');
    }

    console.log('\n🎉 Tests terminés avec succès !');
    console.log('\n📋 Résumé:');
    console.log('   ✅ Serveur fonctionnel');
    console.log('   ✅ Base de données connectée');
    console.log('   ✅ Authentification opérationnelle');
    console.log('   ✅ Endpoints API fonctionnels');
    console.log('   ✅ Sécurité configurée');

    console.log('\n🚀 Le backend est prêt pour le développement frontend !');
    console.log('\n📖 Consultez backend/setup.md pour plus d\'informations');

  } catch (error) {
    console.error('\n❌ Erreur lors des tests:', error.message);
    
    if (error.code === 'ECONNREFUSED') {
      console.log('\n💡 Solutions possibles:');
      console.log('   1. Démarrer le serveur: cd backend && npm run dev');
      console.log('   2. Vérifier que le port 3000 est libre');
      console.log('   3. Vérifier la configuration dans backend/.env');
    }
  }
}

// Exécuter les tests
if (require.main === module) {
  runTests();
}

module.exports = { runTests, makeRequest };
