import { Router } from 'express';
import { prisma } from '../server';
import { asyncHandler, createError } from '../middleware/errorHandler';
import { requireStaff } from '../middleware/auth';
import { validateInvoice, validatePagination } from '../utils/validation';
import { logger } from '../utils/logger';

const router = Router();

/**
 * GET /api/invoices
 * Récupérer toutes les factures avec pagination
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
  const { search, startDate, endDate } = req.query;
  const skip = (page - 1) * limit;

  // Construction des filtres
  const where: any = {};

  if (search) {
    where.OR = [
      { invoiceNumber: { contains: search as string, mode: 'insensitive' } },
      { clientName: { contains: search as string, mode: 'insensitive' } },
      { clientPhone: { contains: search as string, mode: 'insensitive' } },
    ];
  }

  if (startDate && endDate) {
    where.invoiceDate = {
      gte: new Date(startDate as string),
      lte: new Date(endDate as string),
    };
  }

  // Récupération des factures avec pagination
  const [invoices, totalCount] = await Promise.all([
    prisma.invoice.findMany({
      where,
      skip,
      take: limit,
      orderBy: { invoiceDate: 'desc' },
      include: {
        items: {
          select: {
            id: true,
            description: true,
            quantity: true,
            unitPrice: true,
            lineTotal: true,
          },
        },
        _count: {
          select: {
            items: true,
          },
        },
      },
    }),
    prisma.invoice.count({ where }),
  ]);

  const totalPages = Math.ceil(totalCount / limit);

  res.json({
    success: true,
    data: {
      invoices,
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
 * GET /api/invoices/next-number
 * Récupérer le prochain numéro de facture
 */
router.get('/next-number', requireStaff, asyncHandler(async (req, res) => {
  const currentYear = new Date().getFullYear();
  const prefix = `FAC-${currentYear}-`;

  // Trouver la dernière facture de l'année
  const lastInvoice = await prisma.invoice.findFirst({
    where: {
      invoiceNumber: {
        startsWith: prefix,
      },
    },
    orderBy: {
      invoiceNumber: 'desc',
    },
  });

  let nextNumber = 1;
  if (lastInvoice) {
    const lastNumber = parseInt(lastInvoice.invoiceNumber.replace(prefix, ''));
    nextNumber = lastNumber + 1;
  }

  const invoiceNumber = `${prefix}${nextNumber.toString().padStart(4, '0')}`;

  res.json({
    success: true,
    data: {
      invoiceNumber,
      year: currentYear,
      sequence: nextNumber,
    },
  });
}));

/**
 * GET /api/invoices/:id
 * Récupérer une facture par son ID
 */
router.get('/:id', requireStaff, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: {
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
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!invoice) {
    throw createError('Facture non trouvée', 404);
  }

  res.json({
    success: true,
    data: invoice,
  });
}));

/**
 * POST /api/invoices
 * Créer une nouvelle facture
 */
router.post('/', requireStaff, asyncHandler(async (req, res) => {
  const { error, value } = validateInvoice(req.body);
  
  if (error) {
    return res.status(400).json({
      success: false,
      message: 'Données invalides',
      errors: error.details.map(detail => detail.message),
    });
  }

  const { clientName, clientAddress, clientPhone, clientIce, tvaRate, items } = value;

  // Calculer les totaux
  let subtotalHt = 0;
  const validatedItems = [];

  for (const item of items) {
    const lineTotal = item.quantity * item.unitPrice;
    subtotalHt += lineTotal;

    validatedItems.push({
      description: item.description,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      unit: item.unit || 'piece',
      lineTotal,
      productId: item.productId || undefined,
    });
  }

  const tvaAmount = (subtotalHt * tvaRate) / 100;
  const totalAmount = subtotalHt + tvaAmount;

  // Générer le numéro de facture
  const currentYear = new Date().getFullYear();
  const prefix = `FAC-${currentYear}-`;

  const lastInvoice = await prisma.invoice.findFirst({
    where: {
      invoiceNumber: {
        startsWith: prefix,
      },
    },
    orderBy: {
      invoiceNumber: 'desc',
    },
  });

  let nextNumber = 1;
  if (lastInvoice) {
    const lastNumber = parseInt(lastInvoice.invoiceNumber.replace(prefix, ''));
    nextNumber = lastNumber + 1;
  }

  const invoiceNumber = `${prefix}${nextNumber.toString().padStart(4, '0')}`;

  // Créer la facture
  const invoice = await prisma.invoice.create({
    data: {
      invoiceNumber,
      clientName,
      clientAddress,
      clientPhone,
      clientIce,
      subtotalHt,
      tvaRate,
      tvaAmount,
      totalAmount,
      items: {
        create: validatedItems,
      },
    },
    include: {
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

  logger.info(`Invoice created: ${invoiceNumber} - ${totalAmount} MAD by user ${req.user?.username}`);

  res.status(201).json({
    success: true,
    message: 'Facture créée avec succès',
    data: invoice,
  });
}));

/**
 * PUT /api/invoices/:id
 * Mettre à jour une facture
 */
router.put('/:id', requireStaff, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { error, value } = validateInvoice(req.body);
  
  if (error) {
    return res.status(400).json({
      success: false,
      message: 'Données invalides',
      errors: error.details.map(detail => detail.message),
    });
  }

  // Vérifier que la facture existe
  const existingInvoice = await prisma.invoice.findUnique({
    where: { id },
    include: { items: true },
  });

  if (!existingInvoice) {
    throw createError('Facture non trouvée', 404);
  }

  const { clientName, clientAddress, clientPhone, clientIce, tvaRate, items } = value;

  // Calculer les nouveaux totaux
  let subtotalHt = 0;
  const validatedItems = [];

  for (const item of items) {
    const lineTotal = item.quantity * item.unitPrice;
    subtotalHt += lineTotal;

    validatedItems.push({
      description: item.description,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      unit: item.unit || 'piece',
      lineTotal,
      productId: item.productId || undefined,
    });
  }

  const tvaAmount = (subtotalHt * tvaRate) / 100;
  const totalAmount = subtotalHt + tvaAmount;

  // Transaction pour mettre à jour la facture
  const updatedInvoice = await prisma.$transaction(async (tx) => {
    // Supprimer les anciens items
    await tx.invoiceItem.deleteMany({
      where: { invoiceId: id },
    });

    // Mettre à jour la facture avec les nouveaux items
    return await tx.invoice.update({
      where: { id },
      data: {
        clientName,
        clientAddress,
        clientPhone,
        clientIce,
        subtotalHt,
        tvaRate,
        tvaAmount,
        totalAmount,
        items: {
          create: validatedItems,
        },
      },
      include: {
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
  });

  logger.info(`Invoice updated: ${existingInvoice.invoiceNumber} by user ${req.user?.username}`);

  res.json({
    success: true,
    message: 'Facture mise à jour avec succès',
    data: updatedInvoice,
  });
}));

/**
 * DELETE /api/invoices/:id
 * Supprimer une facture
 */
router.delete('/:id', requireStaff, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const invoice = await prisma.invoice.findUnique({
    where: { id },
  });

  if (!invoice) {
    throw createError('Facture non trouvée', 404);
  }

  // Supprimer la facture et ses items (cascade)
  await prisma.invoice.delete({
    where: { id },
  });

  logger.info(`Invoice deleted: ${invoice.invoiceNumber} by user ${req.user?.username}`);

  res.json({
    success: true,
    message: 'Facture supprimée avec succès',
  });
}));

/**
 * GET /api/invoices/stats
 * Récupérer les statistiques des factures
 */
router.get('/stats', requireStaff, asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;

  const where: any = {};

  if (startDate && endDate) {
    where.invoiceDate = {
      gte: new Date(startDate as string),
      lte: new Date(endDate as string),
    };
  }

  const stats = await prisma.invoice.aggregate({
    where,
    _sum: {
      subtotalHt: true,
      tvaAmount: true,
      totalAmount: true,
    },
    _count: true,
    _avg: {
      totalAmount: true,
    },
  });

  // Répartition par taux de TVA
  const tvaBreakdown = await prisma.invoice.groupBy({
    by: ['tvaRate'],
    where,
    _sum: {
      subtotalHt: true,
      tvaAmount: true,
      totalAmount: true,
    },
    _count: true,
  });

  res.json({
    success: true,
    data: {
      total: {
        invoices: stats._count,
        subtotalHt: stats._sum.subtotalHt || 0,
        tvaAmount: stats._sum.tvaAmount || 0,
        totalAmount: stats._sum.totalAmount || 0,
        averageAmount: stats._avg.totalAmount || 0,
      },
      tvaBreakdown,
    },
  });
}));

export default router;
