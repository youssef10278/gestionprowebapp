import { Router } from 'express';
import { prisma } from '../server';
import { asyncHandler, createError } from '../middleware/errorHandler';
import { requireStaff, requireOwner } from '../middleware/auth';
import { validateProduct, validatePagination } from '../utils/validation';
import { logger } from '../utils/logger';

const router = Router();

/**
 * GET /api/products
 * Récupérer tous les produits avec pagination et recherche
 */
router.get('/', requireStaff, asyncHandler(async (req, res) => {
  const { error: paginationError, value: paginationData } = validatePagination(req.query);
  
  if (paginationError) {
    return res.status(400).json({
      success: false,
      message: 'Paramètres de pagination invalides',
      errors: paginationError.details.map(detail => detail.message),
    });
  }

  const { page, limit } = paginationData;
  const { search, category, lowStock } = req.query;
  const skip = (page - 1) * limit;

  // Construction des filtres
  const where: any = {
    isActive: true,
  };

  if (search) {
    where.OR = [
      { name: { contains: search as string, mode: 'insensitive' } },
      { barcode: { contains: search as string, mode: 'insensitive' } },
      { category: { contains: search as string, mode: 'insensitive' } },
    ];
  }

  if (category && category !== 'all') {
    where.category = category;
  }

  if (lowStock === 'true') {
    // Pour les produits en rupture, on utilise une requête raw
    where.AND = [
      { stock: { lte: 100 } }, // Temporaire, sera remplacé par une requête plus complexe
    ];
  }

  // Récupération des produits avec pagination
  const [products, totalCount] = await Promise.all([
    prisma.product.findMany({
      where,
      skip,
      take: limit,
      orderBy: { name: 'asc' },
      select: {
        id: true,
        barcode: true,
        name: true,
        purchasePrice: true,
        priceRetail: true,
        priceWholesale: true,
        priceCarton: true,
        stock: true,
        alertThreshold: true,
        piecesPerCarton: true,
        category: true,
        imagePath: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.product.count({ where }),
  ]);

  const totalPages = Math.ceil(totalCount / limit);

  res.json({
    success: true,
    data: {
      products,
      pagination: {
        currentPage: page,
        totalPages,
        totalCount,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    },
  });
}));

/**
 * GET /api/products/categories
 * Récupérer toutes les catégories de produits
 */
router.get('/categories', requireStaff, asyncHandler(async (req, res) => {
  const categories = await prisma.product.findMany({
    where: {
      isActive: true,
      category: { not: null },
    },
    select: { category: true },
    distinct: ['category'],
    orderBy: { category: 'asc' },
  });

  const categoryList = categories
    .map(p => p.category)
    .filter(Boolean)
    .sort();

  res.json({
    success: true,
    data: categoryList,
  });
}));

/**
 * GET /api/products/low-stock
 * Récupérer les produits en rupture de stock
 */
router.get('/low-stock', requireStaff, asyncHandler(async (req, res) => {
  const lowStockProducts = await prisma.$queryRaw`
    SELECT id, name, barcode, stock, "alertThreshold", category
    FROM products
    WHERE "isActive" = true AND stock <= "alertThreshold"
    ORDER BY stock ASC
  `;

  res.json({
    success: true,
    data: lowStockProducts,
  });
}));

/**
 * GET /api/products/:id
 * Récupérer un produit par son ID
 */
router.get('/:id', requireStaff, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      stockLots: {
        where: { status: 'AVAILABLE' },
        orderBy: { createdAt: 'desc' },
      },
      stockMovements: {
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: { username: true },
          },
        },
      },
    },
  });

  if (!product || !product.isActive) {
    throw createError('Produit non trouvé', 404);
  }

  res.json({
    success: true,
    data: product,
  });
}));

/**
 * POST /api/products
 * Créer un nouveau produit
 */
router.post('/', requireStaff, asyncHandler(async (req, res) => {
  const { error, value } = validateProduct(req.body);
  
  if (error) {
    return res.status(400).json({
      success: false,
      message: 'Données invalides',
      errors: error.details.map(detail => detail.message),
    });
  }

  // Vérifier l'unicité du code-barres s'il est fourni
  if (value.barcode) {
    const existingProduct = await prisma.product.findUnique({
      where: { barcode: value.barcode },
    });

    if (existingProduct) {
      return res.status(409).json({
        success: false,
        message: 'Un produit avec ce code-barres existe déjà',
      });
    }
  }

  const product = await prisma.product.create({
    data: value,
    select: {
      id: true,
      barcode: true,
      name: true,
      purchasePrice: true,
      priceRetail: true,
      priceWholesale: true,
      priceCarton: true,
      stock: true,
      alertThreshold: true,
      piecesPerCarton: true,
      category: true,
      imagePath: true,
      createdAt: true,
    },
  });

  logger.info(`Product created: ${product.name} by user ${req.user?.username}`);

  res.status(201).json({
    success: true,
    message: 'Produit créé avec succès',
    data: product,
  });
}));

/**
 * PUT /api/products/:id
 * Mettre à jour un produit
 */
router.put('/:id', requireStaff, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { error, value } = validateProduct(req.body);
  
  if (error) {
    return res.status(400).json({
      success: false,
      message: 'Données invalides',
      errors: error.details.map(detail => detail.message),
    });
  }

  // Vérifier que le produit existe
  const existingProduct = await prisma.product.findUnique({
    where: { id },
  });

  if (!existingProduct || !existingProduct.isActive) {
    throw createError('Produit non trouvé', 404);
  }

  // Vérifier l'unicité du code-barres s'il est modifié
  if (value.barcode && value.barcode !== existingProduct.barcode) {
    const duplicateProduct = await prisma.product.findUnique({
      where: { barcode: value.barcode },
    });

    if (duplicateProduct) {
      return res.status(409).json({
        success: false,
        message: 'Un produit avec ce code-barres existe déjà',
      });
    }
  }

  const updatedProduct = await prisma.product.update({
    where: { id },
    data: value,
    select: {
      id: true,
      barcode: true,
      name: true,
      purchasePrice: true,
      priceRetail: true,
      priceWholesale: true,
      priceCarton: true,
      stock: true,
      alertThreshold: true,
      piecesPerCarton: true,
      category: true,
      imagePath: true,
      updatedAt: true,
    },
  });

  logger.info(`Product updated: ${updatedProduct.name} by user ${req.user?.username}`);

  res.json({
    success: true,
    message: 'Produit mis à jour avec succès',
    data: updatedProduct,
  });
}));

/**
 * DELETE /api/products/:id
 * Supprimer un produit (soft delete)
 */
router.delete('/:id', requireOwner, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      saleItems: { take: 1 },
      invoiceItems: { take: 1 },
    },
  });

  if (!product || !product.isActive) {
    throw createError('Produit non trouvé', 404);
  }

  // Vérifier s'il y a des ventes ou factures liées
  if (product.saleItems.length > 0 || product.invoiceItems.length > 0) {
    return res.status(400).json({
      success: false,
      message: 'Impossible de supprimer ce produit car il est lié à des ventes ou factures',
    });
  }

  // Soft delete
  await prisma.product.update({
    where: { id },
    data: { isActive: false },
  });

  logger.info(`Product deleted: ${product.name} by user ${req.user?.username}`);

  res.json({
    success: true,
    message: 'Produit supprimé avec succès',
  });
}));

/**
 * POST /api/products/:id/adjust-stock
 * Ajuster le stock d'un produit
 */
router.post('/:id/adjust-stock', requireStaff, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { adjustment, reason } = req.body;

  if (!adjustment || typeof adjustment !== 'number') {
    return res.status(400).json({
      success: false,
      message: 'Ajustement de stock invalide',
    });
  }

  const product = await prisma.product.findUnique({
    where: { id },
  });

  if (!product || !product.isActive) {
    throw createError('Produit non trouvé', 404);
  }

  const newStock = product.stock + adjustment;

  if (newStock < 0) {
    return res.status(400).json({
      success: false,
      message: 'Le stock ne peut pas être négatif',
    });
  }

  // Transaction pour mettre à jour le stock et enregistrer le mouvement
  const result = await prisma.$transaction(async (tx) => {
    // Mettre à jour le stock
    const updatedProduct = await tx.product.update({
      where: { id },
      data: { stock: newStock },
    });

    // Enregistrer le mouvement de stock
    await tx.stockMovement.create({
      data: {
        productId: id,
        movementType: adjustment > 0 ? 'IN' : 'OUT',
        quantity: Math.abs(adjustment),
        referenceType: 'ADJUSTMENT',
        userId: req.user!.id,
        notes: reason || 'Ajustement manuel',
      },
    });

    return updatedProduct;
  });

  logger.info(`Stock adjusted for product ${product.name}: ${adjustment} by user ${req.user?.username}`);

  res.json({
    success: true,
    message: 'Stock ajusté avec succès',
    data: {
      id: result.id,
      name: result.name,
      previousStock: product.stock,
      newStock: result.stock,
      adjustment,
    },
  });
}));

export default router;
