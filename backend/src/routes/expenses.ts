import { Router } from 'express';
import { prisma } from '../server';
import { asyncHandler, createError } from '../middleware/errorHandler';
import { requireStaff, requireOwner } from '../middleware/auth';
import { validatePagination } from '../utils/validation';
import { logger } from '../utils/logger';

const router = Router();

/**
 * GET /api/expenses
 * Récupérer toutes les dépenses avec pagination et filtres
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
  const { search, category, status, startDate, endDate, userId } = req.query;
  const skip = (page - 1) * limit;

  // Construction des filtres
  const where: any = {};

  if (search) {
    where.OR = [
      { description: { contains: search as string, mode: 'insensitive' } },
      { notes: { contains: search as string, mode: 'insensitive' } },
    ];
  }

  if (category) {
    where.category = category;
  }

  if (status) {
    where.status = status;
  }

  if (userId) {
    where.userId = userId;
  }

  if (startDate && endDate) {
    where.date = {
      gte: new Date(startDate as string),
      lte: new Date(endDate as string),
    };
  }

  // Récupération des dépenses avec pagination
  const [expenses, totalCount] = await Promise.all([
    prisma.expense.findMany({
      where,
      skip,
      take: limit,
      orderBy: { date: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            username: true,
          },
        },
      },
    }),
    prisma.expense.count({ where }),
  ]);

  const totalPages = Math.ceil(totalCount / limit);

  res.json({
    success: true,
    data: {
      expenses,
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
 * GET /api/expenses/categories
 * Récupérer toutes les catégories de dépenses
 */
router.get('/categories', requireStaff, asyncHandler(async (req, res) => {
  const categories = await prisma.expense.findMany({
    where: {
      category: { not: null },
    },
    select: { category: true },
    distinct: ['category'],
    orderBy: { category: 'asc' },
  });

  const categoryList = categories
    .map(e => e.category)
    .filter(Boolean)
    .sort();

  res.json({
    success: true,
    data: categoryList,
  });
}));

/**
 * GET /api/expenses/stats
 * Récupérer les statistiques des dépenses
 */
router.get('/stats', requireStaff, asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;

  const where: any = {};

  if (startDate && endDate) {
    where.date = {
      gte: new Date(startDate as string),
      lte: new Date(endDate as string),
    };
  }

  // Statistiques générales
  const [totalStats, categoryStats, statusStats] = await Promise.all([
    // Total des dépenses
    prisma.expense.aggregate({
      where,
      _sum: { amount: true },
      _count: true,
      _avg: { amount: true },
    }),

    // Répartition par catégorie
    prisma.expense.groupBy({
      by: ['category'],
      where,
      _sum: { amount: true },
      _count: true,
    }),

    // Répartition par statut
    prisma.expense.groupBy({
      by: ['status'],
      where,
      _sum: { amount: true },
      _count: true,
    }),
  ]);

  res.json({
    success: true,
    data: {
      total: {
        expenses: totalStats._count,
        amount: totalStats._sum.amount || 0,
        averageAmount: totalStats._avg.amount || 0,
      },
      categories: categoryStats,
      statuses: statusStats,
    },
  });
}));

/**
 * GET /api/expenses/:id
 * Récupérer une dépense par son ID
 */
router.get('/:id', requireStaff, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const expense = await prisma.expense.findUnique({
    where: { id },
    include: {
      user: {
        select: {
          id: true,
          username: true,
          role: true,
        },
      },
    },
  });

  if (!expense) {
    throw createError('Dépense non trouvée', 404);
  }

  res.json({
    success: true,
    data: expense,
  });
}));

/**
 * POST /api/expenses
 * Créer une nouvelle dépense
 */
router.post('/', requireStaff, asyncHandler(async (req, res) => {
  const {
    description,
    amount,
    category,
    date,
    paymentMethod,
    receipt,
    notes,
  } = req.body;

  // Validation basique
  if (!description || !amount || !category || !paymentMethod) {
    return res.status(400).json({
      success: false,
      message: 'Description, montant, catégorie et méthode de paiement requis',
    });
  }

  if (amount <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Le montant doit être positif',
    });
  }

  const expense = await prisma.expense.create({
    data: {
      description,
      amount,
      category,
      date: date ? new Date(date) : new Date(),
      paymentMethod,
      receipt,
      notes,
      userId: req.user!.id,
      status: 'PENDING',
    },
    include: {
      user: {
        select: {
          id: true,
          username: true,
        },
      },
    },
  });

  logger.info(`Expense created: ${description} - ${amount} MAD by user ${req.user?.username}`);

  res.status(201).json({
    success: true,
    message: 'Dépense créée avec succès',
    data: expense,
  });
}));

/**
 * PUT /api/expenses/:id
 * Mettre à jour une dépense
 */
router.put('/:id', requireStaff, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const {
    description,
    amount,
    category,
    date,
    paymentMethod,
    receipt,
    notes,
  } = req.body;

  // Vérifier que la dépense existe
  const existingExpense = await prisma.expense.findUnique({
    where: { id },
  });

  if (!existingExpense) {
    throw createError('Dépense non trouvée', 404);
  }

  // Seul le créateur ou un propriétaire peut modifier
  if (existingExpense.userId !== req.user!.id && req.user!.role !== 'PROPRIETAIRE') {
    return res.status(403).json({
      success: false,
      message: 'Vous ne pouvez modifier que vos propres dépenses',
    });
  }

  // Validation basique
  if (!description || !amount || !category || !paymentMethod) {
    return res.status(400).json({
      success: false,
      message: 'Description, montant, catégorie et méthode de paiement requis',
    });
  }

  if (amount <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Le montant doit être positif',
    });
  }

  const updatedExpense = await prisma.expense.update({
    where: { id },
    data: {
      description,
      amount,
      category,
      date: date ? new Date(date) : existingExpense.date,
      paymentMethod,
      receipt,
      notes,
    },
    include: {
      user: {
        select: {
          id: true,
          username: true,
        },
      },
    },
  });

  logger.info(`Expense updated: ${description} by user ${req.user?.username}`);

  res.json({
    success: true,
    message: 'Dépense mise à jour avec succès',
    data: updatedExpense,
  });
}));

/**
 * PUT /api/expenses/:id/status
 * Mettre à jour le statut d'une dépense (réservé aux propriétaires)
 */
router.put('/:id/status', requireOwner, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  const validStatuses = ['PENDING', 'APPROVED', 'REJECTED'];
  
  if (!status || !validStatuses.includes(status)) {
    return res.status(400).json({
      success: false,
      message: 'Statut invalide',
    });
  }

  // Vérifier que la dépense existe
  const existingExpense = await prisma.expense.findUnique({
    where: { id },
    include: {
      user: {
        select: {
          username: true,
        },
      },
    },
  });

  if (!existingExpense) {
    throw createError('Dépense non trouvée', 404);
  }

  const updatedExpense = await prisma.expense.update({
    where: { id },
    data: { status },
    include: {
      user: {
        select: {
          id: true,
          username: true,
        },
      },
    },
  });

  logger.info(`Expense status updated: ${existingExpense.description} -> ${status} by user ${req.user?.username}`);

  res.json({
    success: true,
    message: 'Statut de la dépense mis à jour avec succès',
    data: updatedExpense,
  });
}));

/**
 * DELETE /api/expenses/:id
 * Supprimer une dépense
 */
router.delete('/:id', requireStaff, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const expense = await prisma.expense.findUnique({
    where: { id },
  });

  if (!expense) {
    throw createError('Dépense non trouvée', 404);
  }

  // Seul le créateur ou un propriétaire peut supprimer
  if (expense.userId !== req.user!.id && req.user!.role !== 'PROPRIETAIRE') {
    return res.status(403).json({
      success: false,
      message: 'Vous ne pouvez supprimer que vos propres dépenses',
    });
  }

  await prisma.expense.delete({
    where: { id },
  });

  logger.info(`Expense deleted: ${expense.description} by user ${req.user?.username}`);

  res.json({
    success: true,
    message: 'Dépense supprimée avec succès',
  });
}));

export default router;
