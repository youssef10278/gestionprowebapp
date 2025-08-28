import { Router } from 'express';
import { prisma } from '../server';
import { asyncHandler, createError } from '../middleware/errorHandler';
import { requireStaff } from '../middleware/auth';
import { validatePagination } from '../utils/validation';
import { logger } from '../utils/logger';

const router = Router();

/**
 * GET /api/quotes
 * Récupérer tous les devis avec pagination et filtres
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
  const { search, status, clientId, startDate, endDate } = req.query;
  const skip = (page - 1) * limit;

  // Construction des filtres
  const where: any = {};

  if (search) {
    where.OR = [
      { number: { contains: search as string, mode: 'insensitive' } },
      { clientName: { contains: search as string, mode: 'insensitive' } },
      { clientPhone: { contains: search as string, mode: 'insensitive' } },
    ];
  }

  if (status) {
    where.status = status;
  }

  if (clientId) {
    where.clientId = clientId;
  }

  if (startDate && endDate) {
    where.dateCreated = {
      gte: new Date(startDate as string),
      lte: new Date(endDate as string),
    };
  }

  // Récupération des devis avec pagination
  const [quotes, totalCount] = await Promise.all([
    prisma.quote.findMany({
      where,
      skip,
      take: limit,
      orderBy: { dateCreated: 'desc' },
      include: {
        client: {
          select: {
            id: true,
            name: true,
            phone: true,
          },
        },
        items: {
          select: {
            id: true,
            productName: true,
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
    prisma.quote.count({ where }),
  ]);

  const totalPages = Math.ceil(totalCount / limit);

  res.json({
    success: true,
    data: {
      quotes,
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
 * GET /api/quotes/next-number
 * Récupérer le prochain numéro de devis
 */
router.get('/next-number', requireStaff, asyncHandler(async (req, res) => {
  const currentYear = new Date().getFullYear();
  const prefix = `DEV-${currentYear}-`;

  // Trouver le dernier devis de l'année
  const lastQuote = await prisma.quote.findFirst({
    where: {
      number: {
        startsWith: prefix,
      },
    },
    orderBy: {
      number: 'desc',
    },
  });

  let nextNumber = 1;
  if (lastQuote) {
    const lastNumber = parseInt(lastQuote.number.replace(prefix, ''));
    nextNumber = lastNumber + 1;
  }

  const quoteNumber = `${prefix}${nextNumber.toString().padStart(4, '0')}`;

  res.json({
    success: true,
    data: {
      quoteNumber,
      year: currentYear,
      sequence: nextNumber,
    },
  });
}));

/**
 * GET /api/quotes/:id
 * Récupérer un devis par son ID
 */
router.get('/:id', requireStaff, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const quote = await prisma.quote.findUnique({
    where: { id },
    include: {
      client: {
        select: {
          id: true,
          name: true,
          phone: true,
          address: true,
          ice: true,
        },
      },
      items: {
        include: {
          product: {
            select: {
              id: true,
              name: true,
              barcode: true,
              priceRetail: true,
              stock: true,
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!quote) {
    throw createError('Devis non trouvé', 404);
  }

  res.json({
    success: true,
    data: quote,
  });
}));

/**
 * POST /api/quotes
 * Créer un nouveau devis
 */
router.post('/', requireStaff, asyncHandler(async (req, res) => {
  const {
    clientId,
    clientName,
    clientPhone,
    clientAddress,
    validityDays = 30,
    items,
    discountType,
    discountValue = 0,
    notes,
    conditions,
  } = req.body;

  // Validation basique
  if (!clientName || !items || items.length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Nom du client et articles requis',
    });
  }

  // Vérifier que le client existe (si ID fourni)
  if (clientId) {
    const client = await prisma.client.findUnique({
      where: { id: clientId },
    });

    if (!client || !client.isActive) {
      throw createError('Client non trouvé', 404);
    }
  }

  // Calculer les totaux
  let subtotal = 0;
  const validatedItems = [];

  for (const item of items) {
    if (!item.productName || !item.quantity || !item.unitPrice) {
      return res.status(400).json({
        success: false,
        message: 'Données d\'article invalides',
      });
    }

    const lineTotal = item.quantity * item.unitPrice;
    subtotal += lineTotal;

    validatedItems.push({
      productId: item.productId || undefined,
      productName: item.productName,
      productReference: item.productReference || undefined,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal,
      discountType: item.discountType || undefined,
      discountValue: item.discountValue || 0,
      discountAmount: item.discountAmount || 0,
      finalPrice: lineTotal - (item.discountAmount || 0),
      notes: item.notes || undefined,
    });
  }

  // Calculer la remise globale
  let discountAmount = 0;
  if (discountType && discountValue > 0) {
    if (discountType === 'PERCENTAGE') {
      discountAmount = (subtotal * discountValue) / 100;
    } else {
      discountAmount = discountValue;
    }
  }

  const totalAmount = subtotal - discountAmount;

  // Générer le numéro de devis
  const currentYear = new Date().getFullYear();
  const prefix = `DEV-${currentYear}-`;

  const lastQuote = await prisma.quote.findFirst({
    where: {
      number: {
        startsWith: prefix,
      },
    },
    orderBy: {
      number: 'desc',
    },
  });

  let nextNumber = 1;
  if (lastQuote) {
    const lastNumber = parseInt(lastQuote.number.replace(prefix, ''));
    nextNumber = lastNumber + 1;
  }

  const quoteNumber = `${prefix}${nextNumber.toString().padStart(4, '0')}`;

  // Calculer la date de validité
  const dateValidity = new Date();
  dateValidity.setDate(dateValidity.getDate() + validityDays);

  // Créer le devis
  const quote = await prisma.quote.create({
    data: {
      number: quoteNumber,
      clientId,
      clientName,
      clientPhone,
      clientAddress,
      dateValidity,
      validityDays,
      subtotal,
      discountType: discountType || undefined,
      discountValue: discountValue || 0,
      discountAmount,
      totalAmount,
      notes,
      conditions,
      createdBy: req.user!.username,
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

  logger.info(`Quote created: ${quoteNumber} - ${totalAmount} MAD by user ${req.user?.username}`);

  res.status(201).json({
    success: true,
    message: 'Devis créé avec succès',
    data: quote,
  });
}));

/**
 * PUT /api/quotes/:id/status
 * Mettre à jour le statut d'un devis
 */
router.put('/:id/status', requireStaff, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  const validStatuses = ['DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'CONVERTED'];
  
  if (!status || !validStatuses.includes(status)) {
    return res.status(400).json({
      success: false,
      message: 'Statut invalide',
    });
  }

  // Vérifier que le devis existe
  const existingQuote = await prisma.quote.findUnique({
    where: { id },
  });

  if (!existingQuote) {
    throw createError('Devis non trouvé', 404);
  }

  const updatedQuote = await prisma.quote.update({
    where: { id },
    data: { status },
    include: {
      client: {
        select: {
          id: true,
          name: true,
          phone: true,
        },
      },
    },
  });

  logger.info(`Quote status updated: ${existingQuote.number} -> ${status} by user ${req.user?.username}`);

  res.json({
    success: true,
    message: 'Statut du devis mis à jour avec succès',
    data: updatedQuote,
  });
}));

/**
 * POST /api/quotes/:id/convert-to-sale
 * Convertir un devis en vente
 */
router.post('/:id/convert-to-sale', requireStaff, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { paymentMethod = 'CASH', amountPaidCash = 0, amountPaidCredit = 0 } = req.body;

  // Récupérer le devis avec ses articles
  const quote = await prisma.quote.findUnique({
    where: { id },
    include: {
      items: {
        include: {
          product: true,
        },
      },
    },
  });

  if (!quote) {
    throw createError('Devis non trouvé', 404);
  }

  if (quote.status === 'CONVERTED') {
    return res.status(400).json({
      success: false,
      message: 'Ce devis a déjà été converti en vente',
    });
  }

  if (quote.status === 'EXPIRED' || quote.status === 'REJECTED') {
    return res.status(400).json({
      success: false,
      message: 'Impossible de convertir un devis expiré ou rejeté',
    });
  }

  // Vérifier les stocks pour les produits liés
  for (const item of quote.items) {
    if (item.product && item.product.stock < item.quantity) {
      return res.status(400).json({
        success: false,
        message: `Stock insuffisant pour le produit "${item.product.name}". Stock disponible: ${item.product.stock}`,
      });
    }
  }

  // Vérifier que les montants payés correspondent au total
  const totalPaid = amountPaidCash + amountPaidCredit;
  if (Math.abs(totalPaid - quote.totalAmount) > 0.01) {
    return res.status(400).json({
      success: false,
      message: 'Le montant payé ne correspond pas au total du devis',
    });
  }

  // Générer un numéro de ticket unique
  const ticketNumber = `T${Date.now()}-${quote.number}`;

  // Transaction pour créer la vente et mettre à jour le devis
  const result = await prisma.$transaction(async (tx) => {
    // Créer la vente
    const sale = await tx.sale.create({
      data: {
        clientId: quote.clientId,
        userId: req.user!.id,
        totalAmount: quote.totalAmount,
        amountPaidCash,
        amountPaidCredit,
        paymentMethod,
        ticketNumber,
        items: {
          create: quote.items.map(item => ({
            productId: item.productId!,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            totalPrice: item.finalPrice,
          })),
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
    for (const item of quote.items) {
      if (item.productId) {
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
            referenceId: sale.id,
            userId: req.user!.id,
            notes: `Vente depuis devis ${quote.number}`,
          },
        });
      }
    }

    // Mettre à jour le solde crédit du client si nécessaire
    if (quote.clientId && amountPaidCredit > 0) {
      await tx.client.update({
        where: { id: quote.clientId },
        data: {
          creditBalance: {
            increment: amountPaidCredit,
          },
        },
      });
    }

    // Marquer le devis comme converti
    await tx.quote.update({
      where: { id },
      data: {
        status: 'CONVERTED',
        convertedSaleId: sale.id,
      },
    });

    return sale;
  });

  logger.info(`Quote converted to sale: ${quote.number} -> ${ticketNumber} by user ${req.user?.username}`);

  res.json({
    success: true,
    message: 'Devis converti en vente avec succès',
    data: result,
  });
}));

/**
 * DELETE /api/quotes/:id
 * Supprimer un devis
 */
router.delete('/:id', requireStaff, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const quote = await prisma.quote.findUnique({
    where: { id },
  });

  if (!quote) {
    throw createError('Devis non trouvé', 404);
  }

  if (quote.status === 'CONVERTED') {
    return res.status(400).json({
      success: false,
      message: 'Impossible de supprimer un devis déjà converti en vente',
    });
  }

  // Supprimer le devis et ses items (cascade)
  await prisma.quote.delete({
    where: { id },
  });

  logger.info(`Quote deleted: ${quote.number} by user ${req.user?.username}`);

  res.json({
    success: true,
    message: 'Devis supprimé avec succès',
  });
}));

export default router;
