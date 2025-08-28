import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../server';
import { generateToken } from '../middleware/auth';
import { asyncHandler, createError } from '../middleware/errorHandler';
import { logger, logSecurityEvent } from '../utils/logger';
import { validateLogin, validateRegister } from '../utils/validation';

const router = Router();

/**
 * POST /api/auth/login
 * Authentification utilisateur
 */
router.post('/login', asyncHandler(async (req, res) => {
  const { error, value } = validateLogin(req.body);
  
  if (error) {
    return res.status(400).json({
      success: false,
      message: 'Données invalides',
      errors: error.details.map(detail => detail.message),
    });
  }

  const { username, password } = value;

  // Rechercher l'utilisateur
  const user = await prisma.user.findUnique({
    where: { username },
    select: {
      id: true,
      username: true,
      passwordHash: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });

  if (!user) {
    logSecurityEvent('Login attempt with invalid username', {
      username,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
    }, 'medium');
    
    return res.status(401).json({
      success: false,
      message: 'Nom d\'utilisateur ou mot de passe incorrect',
    });
  }

  if (!user.isActive) {
    logSecurityEvent('Login attempt with inactive account', {
      userId: user.id,
      username: user.username,
      ip: req.ip,
    }, 'medium');
    
    return res.status(401).json({
      success: false,
      message: 'Compte désactivé',
    });
  }

  // Vérifier le mot de passe
  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  
  if (!isPasswordValid) {
    logSecurityEvent('Login attempt with invalid password', {
      userId: user.id,
      username: user.username,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
    }, 'medium');
    
    return res.status(401).json({
      success: false,
      message: 'Nom d\'utilisateur ou mot de passe incorrect',
    });
  }

  // Générer le token JWT
  const token = generateToken({
    id: user.id,
    username: user.username,
    role: user.role,
  });

  // Log de connexion réussie
  logSecurityEvent('Successful login', {
    userId: user.id,
    username: user.username,
    role: user.role,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
  }, 'low');

  logger.info(`User ${user.username} logged in successfully`);

  res.json({
    success: true,
    message: 'Connexion réussie',
    data: {
      token,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        createdAt: user.createdAt,
      },
    },
  });
}));

/**
 * POST /api/auth/register
 * Inscription d'un nouvel utilisateur (réservé aux propriétaires)
 */
router.post('/register', asyncHandler(async (req, res) => {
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
  logSecurityEvent('New user registered', {
    newUserId: newUser.id,
    newUsername: newUser.username,
    newUserRole: newUser.role,
    ip: req.ip,
  }, 'low');

  logger.info(`New user registered: ${newUser.username} (${newUser.role})`);

  res.status(201).json({
    success: true,
    message: 'Utilisateur créé avec succès',
    data: {
      user: newUser,
    },
  });
}));

/**
 * POST /api/auth/verify
 * Vérification de token (pour vérifier si l'utilisateur est toujours connecté)
 */
router.post('/verify', asyncHandler(async (req, res) => {
  const { token } = req.body;

  if (!token) {
    return res.status(400).json({
      success: false,
      message: 'Token manquant',
    });
  }

  try {
    const jwt = require('jsonwebtoken');
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;

    // Vérifier que l'utilisateur existe toujours
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        username: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Token invalide ou utilisateur inactif',
      });
    }

    res.json({
      success: true,
      message: 'Token valide',
      data: {
        user,
        tokenValid: true,
      },
    });

  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Token invalide',
    });
  }
}));

/**
 * POST /api/auth/refresh
 * Renouvellement de token
 */
router.post('/refresh', asyncHandler(async (req, res) => {
  const { token } = req.body;

  if (!token) {
    return res.status(400).json({
      success: false,
      message: 'Token manquant',
    });
  }

  try {
    const jwt = require('jsonwebtoken');
    // Permettre les tokens expirés pour le refresh
    const decoded = jwt.verify(token, process.env.JWT_SECRET!, { ignoreExpiration: true }) as any;

    // Vérifier que l'utilisateur existe toujours
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        username: true,
        role: true,
        isActive: true,
      },
    });

    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Utilisateur non trouvé ou inactif',
      });
    }

    // Générer un nouveau token
    const newToken = generateToken({
      id: user.id,
      username: user.username,
      role: user.role,
    });

    logger.info(`Token refreshed for user: ${user.username}`);

    res.json({
      success: true,
      message: 'Token renouvelé',
      data: {
        token: newToken,
        user,
      },
    });

  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Token invalide',
    });
  }
}));

export default router;
