import { Router } from 'express';
import { prisma } from '../server';
import { asyncHandler, createError } from '../middleware/errorHandler';
import { requireStaff } from '../middleware/auth';
import { validateSale, validatePagination } from '../utils/validation';
import { logger } from '../utils/logger';
import { v4 as uuidv4 } from 'uuid';

const router = Router();

/**
 * GET /api/sales
 * Récupérer toutes les ventes avec pagination et filtres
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
  const { startDate, endDate, clientId, userId, paymentMethod, status } = req.query;
  const skip = (page - 1) * limit;

  // Construction des filtres
  const where: any = {};

  if (startDate && endDate) {
    where.saleDate = {
      gte: new Date(startDate as string),
      lte: new Date(endDate as string),
    };
  }

  if (clientId) {
    where.clientId = clientId;
  }

  if (userId) {
    where.userId = userId;
  }

  if (paymentMethod) {
    where.paymentMethod = paymentMethod;
  }

  if (status) {
    where.status = status;
  } else {
    where.status = 'COMPLETED'; // Par défaut, ne montrer que les ventes complétées
  }

  // Récupération des ventes avec pagination
  const [sales, totalCount] = await Promise.all([
    prisma.sale.findMany({
      where,
      skip,
      take: limit,
      orderBy: { saleDate: 'desc' },
      include: {
        client: {
          select: {
            id: true,
            name: true,
            phone: true,
          },
        },
        user: {
          select: {
            id: true,
            username: true,
          },
        },
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                barcode: true,
              },
            },
          },
        },
        _count: {
          select: {
            items: true,
          },
        },
      },
    }),
    prisma.sale.count({ where }),
  ]);

  const totalPages = Math.ceil(totalCount / limit);

  res.json({
    success: true,
    data: {
      sales,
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
 * GET /api/sales/stats
 * Récupérer les statistiques des ventes
 */
router.get('/stats', requireStaff, asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;

  const where: any = {
    status: 'COMPLETED',
  };

  if (startDate && endDate) {
    where.saleDate = {
      gte: new Date(startDate as string),
      lte: new Date(endDate as string),
    };
  }

  // Statistiques générales
  const [totalStats, paymentMethodStats, dailyStats] = await Promise.all([
    // Total des ventes
    prisma.sale.aggregate({
      where,
      _sum: {
        totalAmount: true,
        amountPaidCash: true,
        amountPaidCredit: true,
      },
      _count: true,
      _avg: {
        totalAmount: true,
      },
    }),

    // Répartition par méthode de paiement
    prisma.sale.groupBy({
      by: ['paymentMethod'],
      where,
      _sum: {
        totalAmount: true,
      },
      _count: true,
    }),

    // Ventes par jour (7 derniers jours)
    prisma.$queryRaw`
      SELECT 
        DATE("saleDate") as date,
        COUNT(*) as count,
        SUM("totalAmount") as total
      FROM sales 
      WHERE status = 'COMPLETED' 
        AND "saleDate" >= NOW() - INTERVAL '7 days'
      GROUP BY DATE("saleDate")
      ORDER BY date DESC
    `,
  ]);

  res.json({
    success: true,
    data: {
      total: {
        sales: totalStats._count,
        amount: totalStats._sum.totalAmount || 0,
        cashAmount: totalStats._sum.amountPaidCash || 0,
        creditAmount: totalStats._sum.amountPaidCredit || 0,
        averageAmount: totalStats._avg.totalAmount || 0,
      },
      paymentMethods: paymentMethodStats,
      dailyStats,
    },
  });
}));

/**
 * GET /api/sales/:id
 * Récupérer une vente par son ID
 */
router.get('/:id', requireStaff, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const sale = await prisma.sale.findUnique({
    where: { id },
    include: {
      client: {
        select: {
          id: true,
          name: true,
          phone: true,
          address: true,
          creditBalance: true,
        },
      },
      user: {
        select: {
          id: true,
          username: true,
          role: true,
        },
      },
      items: {
        include: {
          product: {
            select: {
              id: true,
              name: true,
              barcode: true,
              category: true,
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      },
      originalSale: {
        select: {
          id: true,
          ticketNumber: true,
          saleDate: true,
        },
      },
      corrections: {
        select: {
          id: true,
          ticketNumber: true,
          saleDate: true,
          status: true,
        },
      },
      returns: {
        select: {
          id: true,
          returnDate: true,
          totalAmount: true,
          status: true,
        },
      },
    },
  });

  if (!sale) {
    throw createError('Vente non trouvée', 404);
  }

  res.json({
    success: true,
    data: sale,
  });
}));

/**
 * POST /api/sales
 * Créer une nouvelle vente
 */
router.post('/', requireStaff, asyncHandler(async (req, res) => {
  const { error, value } = validateSale(req.body);
  
  if (error) {
    return res.status(400).json({
      success: false,
      message: 'Données invalides',
      errors: error.details.map(detail => detail.message),
    });
  }

  const { clientId, items, paymentMethod, amountPaidCash, amountPaidCredit } = value;

  // Vérifier que le client existe (si spécifié)
  if (clientId) {
    const client = await prisma.client.findUnique({
      where: { id: clientId },
    });

    if (!client || !client.isActive) {
      throw createError('Client non trouvé', 404);
    }
  }

  // Vérifier que tous les produits existent et calculer le total
  let totalAmount = 0;
  const validatedItems = [];

  for (const item of items) {
    const product = await prisma.product.findUnique({
      where: { id: item.productId },
    });

    if (!product || !product.isActive) {
      throw createError(`Produit non trouvé: ${item.productId}`, 404);
    }

    if (product.stock < item.quantity) {
      return res.status(400).json({
        success: false,
        message: `Stock insuffisant pour le produit "${product.name}". Stock disponible: ${product.stock}`,
      });
    }

    const itemTotal = item.quantity * item.unitPrice;
    totalAmount += itemTotal;

    validatedItems.push({
      productId: item.productId,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      totalPrice: itemTotal,
    });
  }

  // Vérifier que les montants payés correspondent au total
  const totalPaid = amountPaidCash + amountPaidCredit;
  if (Math.abs(totalPaid - totalAmount) > 0.01) {
    return res.status(400).json({
      success: false,
      message: 'Le montant payé ne correspond pas au total de la vente',
    });
  }

  // Générer un numéro de ticket unique
  const ticketNumber = `T${Date.now()}-${uuidv4().substring(0, 8)}`;

  // Transaction pour créer la vente et mettre à jour les stocks
  const sale = await prisma.$transaction(async (tx) => {
    // Créer la vente
    const newSale = await tx.sale.create({
      data: {
        clientId,
        userId: req.user!.id,
        totalAmount,
        amountPaidCash,
        amountPaidCredit,
        paymentMethod,
        ticketNumber,
        items: {
          create: validatedItems,
        },
      },
      include: {
        client: {
          select: {
            id: true,
            name: true,
            phone: true,
          },
        },
        user: {
          select: {
            id: true,
            username: true,
          },
        },
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                barcode: true,
              },
            },
          },
        },
      },
    });

    // Mettre à jour les stocks des produits
    for (const item of validatedItems) {
      await tx.product.update({
        where: { id: item.productId },
        data: {
          stock: {
            decrement: item.quantity,
          },
        },
      });

      // Enregistrer le mouvement de stock
      await tx.stockMovement.create({
        data: {
          productId: item.productId,
          movementType: 'OUT',
          quantity: item.quantity,
          unitCost: item.unitPrice,
          referenceType: 'SALE',
          referenceId: newSale.id,
          userId: req.user!.id,
          notes: `Vente ${ticketNumber}`,
        },
      });
    }

    // Mettre à jour le solde crédit du client si nécessaire
    if (clientId && amountPaidCredit > 0) {
      await tx.client.update({
        where: { id: clientId },
        data: {
          creditBalance: {
            increment: amountPaidCredit,
          },
        },
      });
    }

    return newSale;
  });

  logger.info(`Sale created: ${ticketNumber} - ${totalAmount} MAD by user ${req.user?.username}`);

  res.status(201).json({
    success: true,
    message: 'Vente créée avec succès',
    data: sale,
  });
}));

/**
 * GET /api/sales/ticket/:ticketNumber
 * Rechercher une vente par numéro de ticket
 */
router.get('/ticket/:ticketNumber', requireStaff, asyncHandler(async (req, res) => {
  const { ticketNumber } = req.params;

  const sale = await prisma.sale.findUnique({
    where: { ticketNumber },
    include: {
      client: {
        select: {
          id: true,
          name: true,
          phone: true,
        },
      },
      user: {
        select: {
          id: true,
          username: true,
        },
      },
      items: {
        include: {
          product: {
            select: {
              id: true,
              name: true,
              barcode: true,
            },
          },
        },
      },
    },
  });

  if (!sale) {
    throw createError('Vente non trouvée', 404);
  }

  res.json({
    success: true,
    data: sale,
  });
}));

export default router;
