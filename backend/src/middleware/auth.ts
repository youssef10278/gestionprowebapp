import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../server';
import { logger, logSecurityEvent } from '../utils/logger';

// Interface pour le payload JWT
interface JWTPayload {
  userId: string;
  username: string;
  role: string;
  iat: number;
  exp: number;
}

// Extension de l'interface Request pour inclure l'utilisateur
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        username: string;
        role: string;
      };
    }
  }
}

/**
 * Middleware d'authentification JWT
 */
export const authMiddleware = async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Récupérer le token depuis l'en-tête Authorization
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      logSecurityEvent('Missing or invalid authorization header', {
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        path: req.path,
      }, 'low');
      
      return res.status(401).json({
        success: false,
        message: 'Token d\'authentification manquant',
      });
    }

    const token = authHeader.substring(7); // Enlever "Bearer "

    // Vérifier et décoder le token
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as JWTPayload;

    // Vérifier que l'utilisateur existe toujours en base
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        username: true,
        role: true,
        isActive: true,
      },
    });

    if (!user) {
      logSecurityEvent('Token valid but user not found', {
        userId: decoded.userId,
        ip: req.ip,
        path: req.path,
      }, 'medium');
      
      return res.status(401).json({
        success: false,
        message: 'Utilisateur non trouvé',
      });
    }

    if (!user.isActive) {
      logSecurityEvent('Inactive user attempted access', {
        userId: user.id,
        username: user.username,
        ip: req.ip,
        path: req.path,
      }, 'medium');
      
      return res.status(401).json({
        success: false,
        message: 'Compte utilisateur désactivé',
      });
    }

    // Ajouter l'utilisateur à la requête
    req.user = {
      id: user.id,
      username: user.username,
      role: user.role,
    };

    next();

  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      logSecurityEvent('Invalid JWT token', {
        error: error.message,
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        path: req.path,
      }, 'medium');
      
      return res.status(401).json({
        success: false,
        message: 'Token invalide',
      });
    }

    if (error instanceof jwt.TokenExpiredError) {
      logSecurityEvent('Expired JWT token', {
        ip: req.ip,
        path: req.path,
      }, 'low');
      
      return res.status(401).json({
        success: false,
        message: 'Token expiré',
      });
    }

    logger.error('Auth middleware error:', error);
    return res.status(500).json({
      success: false,
      message: 'Erreur interne du serveur',
    });
  }
};

/**
 * Middleware pour vérifier les rôles
 */
export const requireRole = (roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentification requise',
      });
    }

    if (!roles.includes(req.user.role)) {
      logSecurityEvent('Insufficient permissions', {
        userId: req.user.id,
        username: req.user.username,
        role: req.user.role,
        requiredRoles: roles,
        path: req.path,
        method: req.method,
      }, 'medium');
      
      return res.status(403).json({
        success: false,
        message: 'Permissions insuffisantes',
      });
    }

    next();
  };
};

/**
 * Middleware pour vérifier si l'utilisateur est propriétaire
 */
export const requireOwner = requireRole(['PROPRIETAIRE']);

/**
 * Middleware pour vérifier si l'utilisateur est propriétaire ou vendeur
 */
export const requireStaff = requireRole(['PROPRIETAIRE', 'VENDEUR']);

/**
 * Utilitaire pour générer un token JWT
 */
export const generateToken = (user: { id: string; username: string; role: string }) => {
  return jwt.sign(
    {
      userId: user.id,
      username: user.username,
      role: user.role,
    },
    process.env.JWT_SECRET!,
    {
      expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    }
  );
};

/**
 * Utilitaire pour vérifier un token sans middleware
 */
export const verifyToken = (token: string): JWTPayload | null => {
  try {
    return jwt.verify(token, process.env.JWT_SECRET!) as JWTPayload;
  } catch (error) {
    return null;
  }
};
