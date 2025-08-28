import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function seed() {
  console.log('🌱 Démarrage du seeding de la base de données...');

  try {
    // Nettoyer la base de données
    console.log('🧹 Nettoyage de la base de données...');
    await prisma.saleItem.deleteMany();
    await prisma.sale.deleteMany();
    await prisma.creditPayment.deleteMany();
    await prisma.client.deleteMany();
    await prisma.stockMovement.deleteMany();
    await prisma.product.deleteMany();
    await prisma.user.deleteMany();
    await prisma.setting.deleteMany();

    // Créer les utilisateurs
    console.log('👥 Création des utilisateurs...');
    const adminPassword = await bcrypt.hash('admin123', 12);
    const vendeurPassword = await bcrypt.hash('vendeur123', 12);

    const admin = await prisma.user.create({
      data: {
        username: 'admin',
        passwordHash: adminPassword,
        role: 'PROPRIETAIRE',
      },
    });

    const vendeur = await prisma.user.create({
      data: {
        username: 'vendeur',
        passwordHash: vendeurPassword,
        role: 'VENDEUR',
      },
    });

    console.log('  ✓ Utilisateurs créés: admin, vendeur');

    // Créer les catégories de produits
    const categories = [
      'Alimentaire',
      'Boissons',
      'Hygiène',
      'Électronique',
      'Vêtements',
      'Maison',
      'Sport',
      'Livres',
    ];

    // Créer les produits
    console.log('📦 Création des produits...');
    const products = [
      {
        barcode: '1234567890123',
        name: 'Pain de mie',
        purchasePrice: 3.5,
        priceRetail: 5.0,
        priceWholesale: 4.5,
        priceCarton: 4.0,
        stock: 50,
        alertThreshold: 10,
        piecesPerCarton: 12,
        category: 'Alimentaire',
      },
      {
        barcode: '2345678901234',
        name: 'Coca Cola 33cl',
        purchasePrice: 2.0,
        priceRetail: 3.5,
        priceWholesale: 3.0,
        priceCarton: 2.8,
        stock: 100,
        alertThreshold: 20,
        piecesPerCarton: 24,
        category: 'Boissons',
      },
      {
        barcode: '3456789012345',
        name: 'Savon Dove',
        purchasePrice: 8.0,
        priceRetail: 12.0,
        priceWholesale: 10.0,
        priceCarton: 9.5,
        stock: 30,
        alertThreshold: 5,
        piecesPerCarton: 6,
        category: 'Hygiène',
      },
      {
        barcode: '4567890123456',
        name: 'Smartphone Samsung A54',
        purchasePrice: 2500.0,
        priceRetail: 3200.0,
        priceWholesale: 3000.0,
        priceCarton: 2900.0,
        stock: 5,
        alertThreshold: 2,
        piecesPerCarton: 1,
        category: 'Électronique',
      },
      {
        barcode: '5678901234567',
        name: 'T-shirt Nike',
        purchasePrice: 80.0,
        priceRetail: 120.0,
        priceWholesale: 100.0,
        priceCarton: 95.0,
        stock: 25,
        alertThreshold: 5,
        piecesPerCarton: 10,
        category: 'Vêtements',
      },
      {
        name: 'Café Arabica 250g',
        purchasePrice: 25.0,
        priceRetail: 35.0,
        priceWholesale: 30.0,
        priceCarton: 28.0,
        stock: 40,
        alertThreshold: 8,
        piecesPerCarton: 12,
        category: 'Alimentaire',
      },
      {
        name: 'Eau minérale 1.5L',
        purchasePrice: 1.5,
        priceRetail: 2.5,
        priceWholesale: 2.0,
        priceCarton: 1.8,
        stock: 200,
        alertThreshold: 50,
        piecesPerCarton: 12,
        category: 'Boissons',
      },
      {
        name: 'Dentifrice Colgate',
        purchasePrice: 12.0,
        priceRetail: 18.0,
        priceWholesale: 15.0,
        priceCarton: 14.0,
        stock: 35,
        alertThreshold: 10,
        piecesPerCarton: 12,
        category: 'Hygiène',
      },
    ];

    const createdProducts = [];
    for (const productData of products) {
      const product = await prisma.product.create({
        data: productData,
      });
      createdProducts.push(product);
    }

    console.log(`  ✓ ${createdProducts.length} produits créés`);

    // Créer les clients
    console.log('👤 Création des clients...');
    const clients = [
      {
        name: 'Ahmed Benali',
        phone: '0661234567',
        address: 'Rue Mohammed V, Casablanca',
        creditBalance: 150.0,
        ice: 'ICE001234567890',
      },
      {
        name: 'Fatima Zahra',
        phone: '0662345678',
        address: 'Avenue Hassan II, Rabat',
        creditBalance: 0.0,
      },
      {
        name: 'Omar Alami',
        phone: '0663456789',
        address: 'Boulevard Zerktouni, Marrakech',
        creditBalance: 75.5,
      },
      {
        name: 'Aicha Bennani',
        phone: '0664567890',
        address: 'Rue de la Liberté, Fès',
        creditBalance: 0.0,
      },
      {
        name: 'Youssef Tazi',
        phone: '0665678901',
        address: 'Avenue Mohammed VI, Tanger',
        creditBalance: 200.0,
        ice: 'ICE987654321098',
      },
    ];

    const createdClients = [];
    for (const clientData of clients) {
      const client = await prisma.client.create({
        data: clientData,
      });
      createdClients.push(client);
    }

    console.log(`  ✓ ${createdClients.length} clients créés`);

    // Créer quelques ventes d'exemple
    console.log('💰 Création des ventes d\'exemple...');
    const sales = [
      {
        clientId: createdClients[0].id,
        userId: vendeur.id,
        items: [
          { productId: createdProducts[0].id, quantity: 2, unitPrice: 5.0 },
          { productId: createdProducts[1].id, quantity: 3, unitPrice: 3.5 },
        ],
        paymentMethod: 'CASH' as const,
        amountPaidCash: 20.5,
        amountPaidCredit: 0,
      },
      {
        clientId: createdClients[1].id,
        userId: admin.id,
        items: [
          { productId: createdProducts[2].id, quantity: 1, unitPrice: 12.0 },
          { productId: createdProducts[6].id, quantity: 4, unitPrice: 2.5 },
        ],
        paymentMethod: 'MIXED' as const,
        amountPaidCash: 15.0,
        amountPaidCredit: 7.0,
      },
    ];

    for (let i = 0; i < sales.length; i++) {
      const saleData = sales[i];
      const totalAmount = saleData.items.reduce((sum, item) => sum + (item.quantity * item.unitPrice), 0);
      const ticketNumber = `T${Date.now()}-${i + 1}`;

      await prisma.sale.create({
        data: {
          clientId: saleData.clientId,
          userId: saleData.userId,
          totalAmount,
          amountPaidCash: saleData.amountPaidCash,
          amountPaidCredit: saleData.amountPaidCredit,
          paymentMethod: saleData.paymentMethod,
          ticketNumber,
          items: {
            create: saleData.items.map(item => ({
              productId: item.productId,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              totalPrice: item.quantity * item.unitPrice,
            })),
          },
        },
      });

      // Mettre à jour les stocks
      for (const item of saleData.items) {
        await prisma.product.update({
          where: { id: item.productId },
          data: {
            stock: {
              decrement: item.quantity,
            },
          },
        });

        // Créer le mouvement de stock
        await prisma.stockMovement.create({
          data: {
            productId: item.productId,
            movementType: 'OUT',
            quantity: item.quantity,
            unitCost: item.unitPrice,
            referenceType: 'SALE',
            userId: saleData.userId,
            notes: `Vente ${ticketNumber}`,
          },
        });
      }
    }

    console.log(`  ✓ ${sales.length} ventes créées`);

    // Créer les paramètres par défaut
    console.log('⚙️ Création des paramètres...');
    const settings = [
      { key: 'company_name', value: 'GestionPro Demo' },
      { key: 'company_address', value: '123 Rue du Commerce, Casablanca, Maroc' },
      { key: 'company_phone', value: '+212 522 123 456' },
      { key: 'company_email', value: 'contact@gestionpro-demo.ma' },
      { key: 'company_website', value: 'www.gestionpro-demo.ma' },
      { key: 'company_ice', value: 'ICE123456789012345' },
      { key: 'company_rc', value: 'RC123456' },
      { key: 'company_patente', value: 'PAT789012' },
      { key: 'company_cnss', value: 'CNSS345678' },
      { key: 'pos_receipt_header', value: 'Merci pour votre achat chez GestionPro Demo' },
      { key: 'pos_receipt_footer', value: 'À bientôt ! Suivez-nous sur nos réseaux sociaux' },
      { key: 'pos_auto_print', value: 'false' },
      { key: 'pos_default_payment_method', value: 'CASH' },
      { key: 'pos_allow_negative_stock', value: 'false' },
      { key: 'pos_barcode_scanner_enabled', value: 'true' },
      { key: 'pos_sound_enabled', value: 'true' },
      { key: 'pos_theme', value: 'light' },
      { key: 'pos_language', value: 'fr' },
    ];

    await prisma.setting.createMany({
      data: settings,
    });

    console.log(`  ✓ ${settings.length} paramètres créés`);

    console.log('🎉 Seeding terminé avec succès !');
    console.log(`
📊 Données créées:
  - Utilisateurs: 2 (admin/admin123, vendeur/vendeur123)
  - Produits: ${createdProducts.length}
  - Clients: ${createdClients.length}
  - Ventes: ${sales.length}
  - Paramètres: ${settings.length}

🔐 Comptes de test:
  - Admin: admin / admin123
  - Vendeur: vendeur / vendeur123
    `);

  } catch (error) {
    console.error('❌ Erreur lors du seeding:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Exécuter le seed si le script est appelé directement
if (require.main === module) {
  seed().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

export { seed };
