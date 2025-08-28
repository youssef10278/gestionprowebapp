import { PrismaClient } from '@prisma/client';
import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import path from 'path';
import { config } from 'dotenv';

// Charger les variables d'environnement
config({ path: path.join(__dirname, '../backend/.env') });

const prisma = new PrismaClient();

// Chemin vers la base SQLite existante
const SQLITE_DB_PATH = path.join(__dirname, '../projet-gestion-maitre/database/main.db');

interface SQLiteUser {
  id: number;
  username: string;
  password: string;
  role: string;
  created_at: string;
}

interface SQLiteProduct {
  id: number;
  barcode?: string;
  name: string;
  purchase_price: number;
  price_retail: number;
  price_wholesale: number;
  price_carton: number;
  stock: number;
  alert_threshold: number;
  pieces_per_carton: number;
  category?: string;
  image_path?: string;
  created_at: string;
  updated_at: string;
}

interface SQLiteClient {
  id: number;
  name: string;
  phone?: string;
  address?: string;
  credit_balance: number;
  ice?: string;
  created_at: string;
  updated_at: string;
}

interface SQLiteSale {
  id: number;
  client_id?: number;
  user_id: number;
  total_amount: number;
  amount_paid_cash: number;
  amount_paid_credit: number;
  sale_date: string;
  status: string;
  original_sale_id?: number;
  ticket_number: string;
  has_returns: number;
  payment_method: string;
  created_at: string;
  updated_at: string;
}

interface SQLiteSaleItem {
  id: number;
  sale_id: number;
  product_id: number;
  quantity: number;
  unit_price: number;
  total_price: number;
  created_at: string;
}

async function migrateData() {
  console.log('🚀 Démarrage de la migration SQLite vers PostgreSQL...');

  try {
    // Ouvrir la base SQLite
    const sqlite = new Database(SQLITE_DB_PATH, { readonly: true });
    console.log('✅ Connexion à SQLite établie');

    // Tester la connexion PostgreSQL
    await prisma.$connect();
    console.log('✅ Connexion à PostgreSQL établie');

    // Nettoyer la base PostgreSQL (optionnel - attention en production!)
    console.log('🧹 Nettoyage de la base PostgreSQL...');
    await prisma.saleItem.deleteMany();
    await prisma.sale.deleteMany();
    await prisma.creditPayment.deleteMany();
    await prisma.client.deleteMany();
    await prisma.stockMovement.deleteMany();
    await prisma.product.deleteMany();
    await prisma.user.deleteMany();
    await prisma.setting.deleteMany();

    // Migration des utilisateurs
    console.log('👥 Migration des utilisateurs...');
    const users = sqlite.prepare('SELECT * FROM users').all() as SQLiteUser[];
    const userMapping = new Map<number, string>();

    for (const user of users) {
      // Convertir le rôle
      const role = user.role === 'Propriétaire' ? 'PROPRIETAIRE' : 'VENDEUR';
      
      // Hacher le mot de passe s'il n'est pas déjà haché
      let passwordHash = user.password;
      if (!user.password.startsWith('$2')) {
        passwordHash = await bcrypt.hash(user.password, 12);
      }

      const newUser = await prisma.user.create({
        data: {
          username: user.username,
          passwordHash,
          role,
          createdAt: new Date(user.created_at),
        },
      });

      userMapping.set(user.id, newUser.id);
      console.log(`  ✓ Utilisateur migré: ${user.username} (${role})`);
    }

    // Migration des produits
    console.log('📦 Migration des produits...');
    const products = sqlite.prepare('SELECT * FROM products').all() as SQLiteProduct[];
    const productMapping = new Map<number, string>();

    for (const product of products) {
      const newProduct = await prisma.product.create({
        data: {
          barcode: product.barcode || null,
          name: product.name,
          purchasePrice: product.purchase_price,
          priceRetail: product.price_retail,
          priceWholesale: product.price_wholesale,
          priceCarton: product.price_carton,
          stock: product.stock,
          alertThreshold: product.alert_threshold,
          piecesPerCarton: product.pieces_per_carton,
          category: product.category || null,
          imagePath: product.image_path || null,
          createdAt: new Date(product.created_at),
          updatedAt: new Date(product.updated_at),
        },
      });

      productMapping.set(product.id, newProduct.id);
      console.log(`  ✓ Produit migré: ${product.name}`);
    }

    // Migration des clients
    console.log('👤 Migration des clients...');
    const clients = sqlite.prepare('SELECT * FROM clients').all() as SQLiteClient[];
    const clientMapping = new Map<number, string>();

    for (const client of clients) {
      const newClient = await prisma.client.create({
        data: {
          name: client.name,
          phone: client.phone || null,
          address: client.address || null,
          creditBalance: client.credit_balance,
          ice: client.ice || null,
          createdAt: new Date(client.created_at),
          updatedAt: new Date(client.updated_at),
        },
      });

      clientMapping.set(client.id, newClient.id);
      console.log(`  ✓ Client migré: ${client.name}`);
    }

    // Migration des ventes
    console.log('💰 Migration des ventes...');
    const sales = sqlite.prepare('SELECT * FROM sales ORDER BY created_at').all() as SQLiteSale[];
    const saleMapping = new Map<number, string>();

    for (const sale of sales) {
      const userId = userMapping.get(sale.user_id);
      const clientId = sale.client_id ? clientMapping.get(sale.client_id) : null;

      if (!userId) {
        console.warn(`  ⚠️ Utilisateur non trouvé pour la vente ${sale.id}, ignorée`);
        continue;
      }

      // Convertir le statut
      let status: 'COMPLETED' | 'RETURNED' | 'CORRECTED' = 'COMPLETED';
      if (sale.status === 'returned') status = 'RETURNED';
      if (sale.status === 'corrected') status = 'CORRECTED';

      // Convertir la méthode de paiement
      let paymentMethod: 'CASH' | 'CHECK' | 'CREDIT' | 'MIXED' = 'CASH';
      if (sale.payment_method === 'check') paymentMethod = 'CHECK';
      if (sale.payment_method === 'credit') paymentMethod = 'CREDIT';
      if (sale.payment_method === 'mixed') paymentMethod = 'MIXED';

      const originalSaleId = sale.original_sale_id ? saleMapping.get(sale.original_sale_id) : null;

      const newSale = await prisma.sale.create({
        data: {
          clientId: clientId || null,
          userId,
          totalAmount: sale.total_amount,
          amountPaidCash: sale.amount_paid_cash,
          amountPaidCredit: sale.amount_paid_credit,
          saleDate: new Date(sale.sale_date),
          status,
          originalSaleId: originalSaleId || null,
          ticketNumber: sale.ticket_number,
          hasReturns: sale.has_returns === 1,
          paymentMethod,
          createdAt: new Date(sale.created_at),
          updatedAt: new Date(sale.updated_at),
        },
      });

      saleMapping.set(sale.id, newSale.id);
      console.log(`  ✓ Vente migrée: ${sale.ticket_number} - ${sale.total_amount} MAD`);
    }

    // Migration des articles de vente
    console.log('🛒 Migration des articles de vente...');
    const saleItems = sqlite.prepare('SELECT * FROM sale_items').all() as SQLiteSaleItem[];

    for (const item of saleItems) {
      const saleId = saleMapping.get(item.sale_id);
      const productId = productMapping.get(item.product_id);

      if (!saleId || !productId) {
        console.warn(`  ⚠️ Vente ou produit non trouvé pour l'article ${item.id}, ignoré`);
        continue;
      }

      await prisma.saleItem.create({
        data: {
          saleId,
          productId,
          quantity: item.quantity,
          unitPrice: item.unit_price,
          totalPrice: item.total_price,
          createdAt: new Date(item.created_at),
        },
      });
    }

    console.log(`  ✓ ${saleItems.length} articles de vente migrés`);

    // Migration des paiements de crédit (si la table existe)
    try {
      console.log('💳 Migration des paiements de crédit...');
      const creditPayments = sqlite.prepare('SELECT * FROM credit_payments').all() as any[];

      for (const payment of creditPayments) {
        const clientId = clientMapping.get(payment.client_id);
        const userId = userMapping.get(payment.user_id);

        if (!clientId || !userId) {
          console.warn(`  ⚠️ Client ou utilisateur non trouvé pour le paiement ${payment.id}, ignoré`);
          continue;
        }

        await prisma.creditPayment.create({
          data: {
            clientId,
            userId,
            amountPaid: payment.amount_paid,
            paymentDate: new Date(payment.payment_date),
            note: payment.note || null,
            createdAt: new Date(payment.created_at),
          },
        });
      }

      console.log(`  ✓ ${creditPayments.length} paiements de crédit migrés`);
    } catch (error) {
      console.log('  ℹ️ Table credit_payments non trouvée, ignorée');
    }

    // Créer des paramètres par défaut
    console.log('⚙️ Création des paramètres par défaut...');
    const defaultSettings = [
      { key: 'company_name', value: 'GestionPro' },
      { key: 'company_address', value: '' },
      { key: 'company_phone', value: '' },
      { key: 'company_email', value: '' },
      { key: 'pos_receipt_header', value: 'Merci pour votre achat' },
      { key: 'pos_receipt_footer', value: 'À bientôt !' },
      { key: 'pos_auto_print', value: 'false' },
      { key: 'pos_default_payment_method', value: 'CASH' },
      { key: 'pos_allow_negative_stock', value: 'false' },
      { key: 'pos_barcode_scanner_enabled', value: 'true' },
      { key: 'pos_sound_enabled', value: 'true' },
      { key: 'pos_theme', value: 'light' },
      { key: 'pos_language', value: 'fr' },
    ];

    await prisma.setting.createMany({
      data: defaultSettings,
    });

    console.log(`  ✓ ${defaultSettings.length} paramètres créés`);

    // Fermer les connexions
    sqlite.close();
    await prisma.$disconnect();

    console.log('🎉 Migration terminée avec succès !');
    console.log(`
📊 Résumé de la migration:
  - Utilisateurs: ${users.length}
  - Produits: ${products.length}
  - Clients: ${clients.length}
  - Ventes: ${sales.length}
  - Articles de vente: ${saleItems.length}
  - Paramètres: ${defaultSettings.length}
    `);

  } catch (error) {
    console.error('❌ Erreur lors de la migration:', error);
    process.exit(1);
  }
}

// Exécuter la migration si le script est appelé directement
if (require.main === module) {
  migrateData();
}

export { migrateData };
