import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import { logger, logError } from '../utils/logger';

// Interface pour les erreurs personnalisées
export interface AppError extends Error {
  statusCode?: number;
  isOperational?: boolean;
}

/**
 * Middleware de gestion globale des erreurs
 */
export const errorHandler = (
  error: AppError | Error,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  let statusCode = 500;
  let message = 'Erreur interne du serveur';
  let details: any = undefined;

  // Log de l'erreur
  logError(`Error in ${req.method} ${req.path}`, error);

  // Gestion des erreurs Prisma
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    statusCode = 400;
    
    switch (error.code) {
      case 'P2002':
        // Violation de contrainte unique
        const target = error.meta?.target as string[];
        message = `Conflit de données : ${target ? target.join(', ') : 'champ'} déjà existant`;
        break;
        
      case 'P2025':
        // Enregistrement non trouvé
        statusCode = 404;
        message = 'Ressource non trouvée';
        break;
        
      case 'P2003':
        // Violation de contrainte de clé étrangère
        message = 'Violation de contrainte : référence invalide';
        break;
        
      case 'P2014':
        // Violation de contrainte de relation
        message = 'Impossible de supprimer : des éléments liés existent';
        break;
        
      default:
        message = 'Erreur de base de données';
        if (process.env.NODE_ENV === 'development') {
          details = {
            code: error.code,
            meta: error.meta,
          };
        }
    }
  }
  
  // Gestion des erreurs Prisma de validation
  else if (error instanceof Prisma.PrismaClientValidationError) {
    statusCode = 400;
    message = 'Données invalides';
    if (process.env.NODE_ENV === 'development') {
      details = { validation: error.message };
    }
  }
  
  // Gestion des erreurs Prisma de connexion
  else if (error instanceof Prisma.PrismaClientInitializationError) {
    statusCode = 503;
    message = 'Service temporairement indisponible';
    logError('Database connection error', error);
  }
  
  // Gestion des erreurs personnalisées
  else if ('statusCode' in error && error.statusCode) {
    statusCode = error.statusCode;
    message = error.message;
  }
  
  // Gestion des erreurs de validation JSON
  else if (error instanceof SyntaxError && 'body' in error) {
    statusCode = 400;
    message = 'Format JSON invalide';
  }
  
  // Gestion des erreurs de type
  else if (error.name === 'ValidationError') {
    statusCode = 400;
    message = 'Données de validation invalides';
    if (process.env.NODE_ENV === 'development') {
      details = { validation: error.message };
    }
  }
  
  // Gestion des erreurs de cast (MongoDB style, mais peut être utile)
  else if (error.name === 'CastError') {
    statusCode = 400;
    message = 'Format d\'identifiant invalide';
  }

  // En développement, inclure plus de détails
  if (process.env.NODE_ENV === 'development' && !details) {
    details = {
      stack: error.stack,
      name: error.name,
    };
  }

  // Réponse d'erreur standardisée
  const errorResponse: any = {
    success: false,
    message,
    timestamp: new Date().toISOString(),
    path: req.path,
    method: req.method,
  };

  // Ajouter les détails si disponibles
  if (details) {
    errorResponse.details = details;
  }

  // Ajouter l'ID de requête pour le debugging
  if (req.headers['x-request-id']) {
    errorResponse.requestId = req.headers['x-request-id'];
  }

  res.status(statusCode).json(errorResponse);
};

/**
 * Middleware pour les routes non trouvées
 */
export const notFound = (req: Request, res: Response, next: NextFunction) => {
  const error = new Error(`Route non trouvée - ${req.originalUrl}`) as AppError;
  error.statusCode = 404;
  next(error);
};

/**
 * Utilitaire pour créer des erreurs personnalisées
 */
export const createError = (message: string, statusCode: number = 500): AppError => {
  const error = new Error(message) as AppError;
  error.statusCode = statusCode;
  error.isOperational = true;
  return error;
};

/**
 * Wrapper pour les fonctions async pour capturer automatiquement les erreurs
 */
export const asyncHandler = (fn: Function) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

/**
 * Middleware de validation des erreurs opérationnelles
 */
export const isOperationalError = (error: Error): boolean => {
  if ('isOperational' in error) {
    return (error as AppError).isOperational === true;
  }
  return false;
};
