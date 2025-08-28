import { Request, Response, NextFunction } from 'express';

/**
 * Middleware pour gérer les routes non trouvées (404)
 */
export const notFound = (req: Request, res: Response, next: NextFunction) => {
  const error = new Error(`Route non trouvée - ${req.method} ${req.originalUrl}`);
  res.status(404).json({
    success: false,
    message: 'Route non trouvée',
    path: req.originalUrl,
    method: req.method,
    timestamp: new Date().toISOString(),
    availableRoutes: [
      'GET /health',
      'GET /api/health/db',
      'POST /api/auth/login',
      'POST /api/auth/register',
      'GET /api/products',
      'GET /api/clients',
      'GET /api/sales',
      'GET /api/dashboard/stats',
    ],
  });
};
