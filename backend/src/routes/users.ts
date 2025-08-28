import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../server';
import { asyncHandler, createError } from '../middleware/errorHandler';
import { requireOwner, requireStaff } from '../middleware/auth';
import { validateRegister } from '../utils/validation';
import { logger, logSecurityEvent } from '../utils/logger';

const router = Router();

/**
 * GET /api/users
 * Récupérer tous les utilisateurs (réservé aux propriétaires)
 */
router.get('/', requireOwner, asyncHandler(async (req, res) => {
  const users = await prisma.user.findMany({
    where: { isActive: true },
    select: {
      id: true,
      username: true,
      role: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: {
          sales: true,
          expenses: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  res.json({
    success: true,
    data: users,
  });
}));

/**
 * GET /api/users/me
 * Récupérer les informations de l'utilisateur connecté
 */
router.get('/me', requireStaff, asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: {
      id: true,
      username: true,
      role: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: {
          sales: true,
          expenses: true,
        },
      },
    },
  });

  if (!user) {
    throw createError('Utilisateur non trouvé', 404);
  }

  res.json({
    success: true,
    data: user,
  });
}));

/**
 * GET /api/users/:id
 * Récupérer un utilisateur par son ID (réservé aux propriétaires)
 */
router.get('/:id', requireOwner, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      username: true,
      role: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
      sales: {
        take: 10,
        orderBy: { saleDate: 'desc' },
        select: {
          id: true,
          totalAmount: true,
          saleDate: true,
          ticketNumber: true,
          client: {
            select: { name: true },
          },
        },
      },
      _count: {
        select: {
          sales: true,
          expenses: true,
          creditPayments: true,
        },
      },
    },
  });

  if (!user || !user.isActive) {
    throw createError('Utilisateur non trouvé', 404);
  }

  // Calculer des statistiques
  const salesStats = await prisma.sale.aggregate({
    where: {
      userId: id,
      status: 'COMPLETED',
    },
    _sum: { totalAmount: true },
    _count: true,
  });

  res.json({
    success: true,
    data: {
      ...user,
      statistics: {
        totalSales: salesStats._count,
        totalSalesAmount: salesStats._sum.totalAmount || 0,
      },
    },
  });
}));

/**
 * POST /api/users
 * Créer un nouvel utilisateur (réservé aux propriétaires)
 */
router.post('/', requireOwner, asyncHandler(async (req, res) => {
  const { error, value } = validateRegister(req.body);
  
  if (error) {
    return res.status(400).json({
      success: false,
      message: 'Données invalides',
      errors: error.details.map(detail => detail.message),
    });
  }

  const { username, password, role } = value;

  // Vérifier si l'utilisateur existe déjà
  const existingUser = await prisma.user.findUnique({
    where: { username },
  });

  if (existingUser) {
    return res.status(409).json({
      success: false,
      message: 'Nom d\'utilisateur déjà utilisé',
    });
  }

  // Hacher le mot de passe
  const saltRounds = 12;
  const passwordHash = await bcrypt.hash(password, saltRounds);

  // Créer l'utilisateur
  const newUser = await prisma.user.create({
    data: {
      username,
      passwordHash,
      role: role || 'VENDEUR',
    },
    select: {
      id: true,
      username: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });

  // Log de création d'utilisateur
  logSecurityEvent('User created by admin', {
    newUserId: newUser.id,
    newUsername: newUser.username,
    newUserRole: newUser.role,
    createdBy: req.user?.username,
    createdById: req.user?.id,
  }, 'low');

  logger.info(`User created: ${newUser.username} (${newUser.role}) by ${req.user?.username}`);

  res.status(201).json({
    success: true,
    message: 'Utilisateur créé avec succès',
    data: newUser,
  });
}));

/**
 * PUT /api/users/:id
 * Mettre à jour un utilisateur (réservé aux propriétaires)
 */
router.put('/:id', requireOwner, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { username, role, isActive } = req.body;

  // Validation basique
  if (!username || !role) {
    return res.status(400).json({
      success: false,
      message: 'Nom d\'utilisateur et rôle requis',
    });
  }

  if (!['PROPRIETAIRE', 'VENDEUR'].includes(role)) {
    return res.status(400).json({
      success: false,
      message: 'Rôle invalide',
    });
  }

  // Vérifier que l'utilisateur existe
  const existingUser = await prisma.user.findUnique({
    where: { id },
  });

  if (!existingUser) {
    throw createError('Utilisateur non trouvé', 404);
  }

  // Empêcher la modification de son propre compte
  if (id === req.user!.id) {
    return res.status(400).json({
      success: false,
      message: 'Vous ne pouvez pas modifier votre propre compte',
    });
  }

  // Vérifier l'unicité du nom d'utilisateur si modifié
  if (username !== existingUser.username) {
    const duplicateUser = await prisma.user.findUnique({
      where: { username },
    });

    if (duplicateUser) {
      return res.status(409).json({
        success: false,
        message: 'Ce nom d\'utilisateur est déjà utilisé',
      });
    }
  }

  const updatedUser = await prisma.user.update({
    where: { id },
    data: {
      username,
      role,
      isActive: isActive !== undefined ? isActive : existingUser.isActive,
    },
    select: {
      id: true,
      username: true,
      role: true,
      isActive: true,
      updatedAt: true,
    },
  });

  logSecurityEvent('User updated by admin', {
    updatedUserId: updatedUser.id,
    updatedUsername: updatedUser.username,
    updatedUserRole: updatedUser.role,
    updatedBy: req.user?.username,
    updatedById: req.user?.id,
    changes: {
      username: existingUser.username !== username,
      role: existingUser.role !== role,
      isActive: existingUser.isActive !== isActive,
    },
  }, 'medium');

  logger.info(`User updated: ${updatedUser.username} by ${req.user?.username}`);

  res.json({
    success: true,
    message: 'Utilisateur mis à jour avec succès',
    data: updatedUser,
  });
}));

/**
 * PUT /api/users/:id/password
 * Changer le mot de passe d'un utilisateur (réservé aux propriétaires)
 */
router.put('/:id/password', requireOwner, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { newPassword } = req.body;

  if (!newPassword || newPassword.length < 8) {
    return res.status(400).json({
      success: false,
      message: 'Le nouveau mot de passe doit contenir au moins 8 caractères',
    });
  }

  // Vérifier que l'utilisateur existe
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, username: true, isActive: true },
  });

  if (!user || !user.isActive) {
    throw createError('Utilisateur non trouvé', 404);
  }

  // Hacher le nouveau mot de passe
  const saltRounds = 12;
  const passwordHash = await bcrypt.hash(newPassword, saltRounds);

  await prisma.user.update({
    where: { id },
    data: { passwordHash },
  });

  logSecurityEvent('Password changed by admin', {
    targetUserId: user.id,
    targetUsername: user.username,
    changedBy: req.user?.username,
    changedById: req.user?.id,
  }, 'medium');

  logger.info(`Password changed for user: ${user.username} by ${req.user?.username}`);

  res.json({
    success: true,
    message: 'Mot de passe mis à jour avec succès',
  });
}));

/**
 * PUT /api/users/me/password
 * Changer son propre mot de passe
 */
router.put('/me/password', requireStaff, asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    return res.status(400).json({
      success: false,
      message: 'Mot de passe actuel et nouveau mot de passe requis',
    });
  }

  if (newPassword.length < 8) {
    return res.status(400).json({
      success: false,
      message: 'Le nouveau mot de passe doit contenir au moins 8 caractères',
    });
  }

  // Récupérer l'utilisateur avec son mot de passe
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: {
      id: true,
      username: true,
      passwordHash: true,
    },
  });

  if (!user) {
    throw createError('Utilisateur non trouvé', 404);
  }

  // Vérifier le mot de passe actuel
  const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.passwordHash);
  
  if (!isCurrentPasswordValid) {
    logSecurityEvent('Failed password change attempt', {
      userId: user.id,
      username: user.username,
      reason: 'Invalid current password',
    }, 'medium');
    
    return res.status(400).json({
      success: false,
      message: 'Mot de passe actuel incorrect',
    });
  }

  // Hacher le nouveau mot de passe
  const saltRounds = 12;
  const passwordHash = await bcrypt.hash(newPassword, saltRounds);

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash },
  });

  logSecurityEvent('Password changed by user', {
    userId: user.id,
    username: user.username,
  }, 'low');

  logger.info(`Password changed by user: ${user.username}`);

  res.json({
    success: true,
    message: 'Mot de passe mis à jour avec succès',
  });
}));

/**
 * DELETE /api/users/:id
 * Supprimer un utilisateur (soft delete, réservé aux propriétaires)
 */
router.delete('/:id', requireOwner, asyncHandler(async (req, res) => {
  const { id } = req.params;

  // Empêcher la suppression de son propre compte
  if (id === req.user!.id) {
    return res.status(400).json({
      success: false,
      message: 'Vous ne pouvez pas supprimer votre propre compte',
    });
  }

  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      username: true,
      role: true,
      isActive: true,
      _count: {
        select: {
          sales: true,
          expenses: true,
        },
      },
    },
  });

  if (!user || !user.isActive) {
    throw createError('Utilisateur non trouvé', 404);
  }

  // Soft delete
  await prisma.user.update({
    where: { id },
    data: { isActive: false },
  });

  logSecurityEvent('User deleted by admin', {
    deletedUserId: user.id,
    deletedUsername: user.username,
    deletedUserRole: user.role,
    deletedBy: req.user?.username,
    deletedById: req.user?.id,
    hadSales: user._count.sales > 0,
    hadExpenses: user._count.expenses > 0,
  }, 'medium');

  logger.info(`User deleted: ${user.username} by ${req.user?.username}`);

  res.json({
    success: true,
    message: 'Utilisateur supprimé avec succès',
  });
}));

export default router;
