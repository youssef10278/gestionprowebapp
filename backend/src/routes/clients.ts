import { Router } from 'express';
import { prisma } from '../server';
import { asyncHandler, createError } from '../middleware/errorHandler';
import { requireStaff, requireOwner } from '../middleware/auth';
import { validateClient, validatePagination } from '../utils/validation';
import { logger } from '../utils/logger';

const router = Router();

/**
 * GET /api/clients
 * Récupérer tous les clients avec pagination et recherche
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
  const { search, hasCredit } = req.query;
  const skip = (page - 1) * limit;

  // Construction des filtres
  const where: any = {
    isActive: true,
  };

  if (search) {
    where.OR = [
      { name: { contains: search as string, mode: 'insensitive' } },
      { phone: { contains: search as string, mode: 'insensitive' } },
      { ice: { contains: search as string, mode: 'insensitive' } },
    ];
  }

  if (hasCredit === 'true') {
    where.creditBalance = { gt: 0 };
  } else if (hasCredit === 'false') {
    where.creditBalance = { lte: 0 };
  }

  // Récupération des clients avec pagination
  const [clients, totalCount] = await Promise.all([
    prisma.client.findMany({
      where,
      skip,
      take: limit,
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        phone: true,
        address: true,
        creditBalance: true,
        ice: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            sales: true,
          },
        },
      },
    }),
    prisma.client.count({ where }),
  ]);

  const totalPages = Math.ceil(totalCount / limit);

  res.json({
    success: true,
    data: {
      clients,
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
 * GET /api/clients/debtors
 * Récupérer tous les clients ayant des dettes
 */
router.get('/debtors', requireStaff, asyncHandler(async (req, res) => {
  const debtors = await prisma.client.findMany({
    where: {
      isActive: true,
      creditBalance: { gt: 0 },
    },
    select: {
      id: true,
      name: true,
      phone: true,
      creditBalance: true,
      _count: {
        select: {
          sales: {
            where: {
              amountPaidCredit: { gt: 0 },
            },
          },
        },
      },
    },
    orderBy: { creditBalance: 'desc' },
  });

  // Calculer des statistiques supplémentaires
  const totalDebt = debtors.reduce((sum, client) => sum + client.creditBalance, 0);

  res.json({
    success: true,
    data: {
      debtors,
      statistics: {
        totalDebtors: debtors.length,
        totalDebt,
        averageDebt: debtors.length > 0 ? totalDebt / debtors.length : 0,
      },
    },
  });
}));

/**
 * GET /api/clients/:id
 * Récupérer un client par son ID avec ses statistiques
 */
router.get('/:id', requireStaff, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const client = await prisma.client.findUnique({
    where: { id },
    include: {
      sales: {
        take: 10,
        orderBy: { saleDate: 'desc' },
        select: {
          id: true,
          totalAmount: true,
          amountPaidCash: true,
          amountPaidCredit: true,
          saleDate: true,
          ticketNumber: true,
          paymentMethod: true,
        },
      },
      creditPayments: {
        take: 10,
        orderBy: { paymentDate: 'desc' },
        select: {
          id: true,
          amountPaid: true,
          paymentDate: true,
          note: true,
          user: {
            select: { username: true },
          },
        },
      },
      _count: {
        select: {
          sales: true,
          creditPayments: true,
        },
      },
    },
  });

  if (!client || !client.isActive) {
    throw createError('Client non trouvé', 404);
  }

  // Calculer des statistiques
  const totalPurchases = await prisma.sale.aggregate({
    where: {
      clientId: id,
      status: 'COMPLETED',
    },
    _sum: { totalAmount: true },
    _count: true,
  });

  const totalCreditPayments = await prisma.creditPayment.aggregate({
    where: { clientId: id },
    _sum: { amountPaid: true },
  });

  res.json({
    success: true,
    data: {
      ...client,
      statistics: {
        totalPurchases: totalPurchases._sum.totalAmount || 0,
        totalSales: totalPurchases._count,
        totalCreditPayments: totalCreditPayments._sum.amountPaid || 0,
        totalCreditPaymentsCount: client._count.creditPayments,
      },
    },
  });
}));

/**
 * POST /api/clients
 * Créer un nouveau client
 */
router.post('/', requireStaff, asyncHandler(async (req, res) => {
  const { error, value } = validateClient(req.body);
  
  if (error) {
    return res.status(400).json({
      success: false,
      message: 'Données invalides',
      errors: error.details.map(detail => detail.message),
    });
  }

  // Vérifier les doublons potentiels
  const existingClient = await prisma.client.findFirst({
    where: {
      name: value.name,
      phone: value.phone || undefined,
      isActive: true,
    },
  });

  if (existingClient) {
    return res.status(409).json({
      success: false,
      message: 'Un client avec ce nom et ce numéro de téléphone existe déjà',
      suggestion: {
        id: existingClient.id,
        name: existingClient.name,
        phone: existingClient.phone,
      },
    });
  }

  const client = await prisma.client.create({
    data: value,
    select: {
      id: true,
      name: true,
      phone: true,
      address: true,
      creditBalance: true,
      ice: true,
      createdAt: true,
    },
  });

  logger.info(`Client created: ${client.name} by user ${req.user?.username}`);

  res.status(201).json({
    success: true,
    message: 'Client créé avec succès',
    data: client,
  });
}));

/**
 * POST /api/clients/force
 * Créer un client en forçant (même s'il y a des doublons potentiels)
 */
router.post('/force', requireStaff, asyncHandler(async (req, res) => {
  const { error, value } = validateClient(req.body);
  
  if (error) {
    return res.status(400).json({
      success: false,
      message: 'Données invalides',
      errors: error.details.map(detail => detail.message),
    });
  }

  const client = await prisma.client.create({
    data: value,
    select: {
      id: true,
      name: true,
      phone: true,
      address: true,
      creditBalance: true,
      ice: true,
      createdAt: true,
    },
  });

  logger.info(`Client force created: ${client.name} by user ${req.user?.username}`);

  res.status(201).json({
    success: true,
    message: 'Client créé avec succès (forcé)',
    data: client,
  });
}));

/**
 * PUT /api/clients/:id
 * Mettre à jour un client
 */
router.put('/:id', requireStaff, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { error, value } = validateClient(req.body);
  
  if (error) {
    return res.status(400).json({
      success: false,
      message: 'Données invalides',
      errors: error.details.map(detail => detail.message),
    });
  }

  // Vérifier que le client existe
  const existingClient = await prisma.client.findUnique({
    where: { id },
  });

  if (!existingClient || !existingClient.isActive) {
    throw createError('Client non trouvé', 404);
  }

  // Vérifier les doublons si le nom ou téléphone change
  if (value.name !== existingClient.name || value.phone !== existingClient.phone) {
    const duplicateClient = await prisma.client.findFirst({
      where: {
        name: value.name,
        phone: value.phone || undefined,
        isActive: true,
        id: { not: id },
      },
    });

    if (duplicateClient) {
      return res.status(409).json({
        success: false,
        message: 'Un autre client avec ce nom et ce numéro de téléphone existe déjà',
      });
    }
  }

  const updatedClient = await prisma.client.update({
    where: { id },
    data: value,
    select: {
      id: true,
      name: true,
      phone: true,
      address: true,
      creditBalance: true,
      ice: true,
      updatedAt: true,
    },
  });

  logger.info(`Client updated: ${updatedClient.name} by user ${req.user?.username}`);

  res.json({
    success: true,
    message: 'Client mis à jour avec succès',
    data: updatedClient,
  });
}));

/**
 * DELETE /api/clients/:id
 * Supprimer un client (soft delete)
 */
router.delete('/:id', requireOwner, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const client = await prisma.client.findUnique({
    where: { id },
    include: {
      sales: { take: 1 },
      quotes: { take: 1 },
    },
  });

  if (!client || !client.isActive) {
    throw createError('Client non trouvé', 404);
  }

  // Vérifier s'il y a des ventes ou devis liés
  if (client.sales.length > 0 || client.quotes.length > 0) {
    return res.status(400).json({
      success: false,
      message: 'Impossible de supprimer ce client car il a des ventes ou devis associés',
    });
  }

  // Vérifier s'il a un solde crédit
  if (client.creditBalance > 0) {
    return res.status(400).json({
      success: false,
      message: 'Impossible de supprimer ce client car il a un solde crédit positif',
    });
  }

  // Soft delete
  await prisma.client.update({
    where: { id },
    data: { isActive: false },
  });

  logger.info(`Client deleted: ${client.name} by user ${req.user?.username}`);

  res.json({
    success: true,
    message: 'Client supprimé avec succès',
  });
}));

export default router;
