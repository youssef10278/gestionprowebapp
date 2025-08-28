import winston from 'winston';

// Configuration des niveaux de log personnalisés
const levels = {
  error: 0,
  warn: 1,
  info: 2,
  http: 3,
  debug: 4,
};

// Configuration des couleurs pour chaque niveau
const colors = {
  error: 'red',
  warn: 'yellow',
  info: 'green',
  http: 'magenta',
  debug: 'white',
};

// Ajouter les couleurs à winston
winston.addColors(colors);

// Format personnalisé pour les logs
const format = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss:ms' }),
  winston.format.colorize({ all: true }),
  winston.format.printf(
    (info) => `${info.timestamp} ${info.level}: ${info.message}`,
  ),
);

// Configuration des transports (où les logs sont envoyés)
const transports = [
  // Console pour le développement
  new winston.transports.Console({
    format: winston.format.combine(
      winston.format.colorize(),
      winston.format.simple()
    )
  }),
];

// En production, ajouter des logs vers des fichiers
if (process.env.NODE_ENV === 'production') {
  transports.push(
    // Logs d'erreur dans un fichier séparé
    new winston.transports.File({
      filename: 'logs/error.log',
      level: 'error',
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.json()
      )
    }),
    // Tous les logs dans un fichier général
    new winston.transports.File({
      filename: 'logs/combined.log',
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.json()
      )
    })
  );
}

// Création du logger
export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  levels,
  format,
  transports,
  // Ne pas quitter le processus en cas d'erreur de log
  exitOnError: false,
});

// Stream pour Morgan (logging HTTP)
export const morganStream = {
  write: (message: string) => {
    logger.http(message.substring(0, message.lastIndexOf('\n')));
  },
};

// Fonctions utilitaires pour différents types de logs
export const logError = (message: string, error?: any) => {
  logger.error(`${message}${error ? `: ${error.message || error}` : ''}`);
  if (error?.stack && process.env.NODE_ENV === 'development') {
    logger.debug(error.stack);
  }
};

export const logInfo = (message: string, data?: any) => {
  logger.info(`${message}${data ? ` - ${JSON.stringify(data)}` : ''}`);
};

export const logWarn = (message: string, data?: any) => {
  logger.warn(`${message}${data ? ` - ${JSON.stringify(data)}` : ''}`);
};

export const logDebug = (message: string, data?: any) => {
  logger.debug(`${message}${data ? ` - ${JSON.stringify(data)}` : ''}`);
};

// Log spécifique pour les requêtes API
export const logApiRequest = (method: string, url: string, userId?: string, duration?: number) => {
  const message = `${method} ${url}${userId ? ` - User: ${userId}` : ''}${duration ? ` - ${duration}ms` : ''}`;
  logger.http(message);
};

// Log pour les erreurs de base de données
export const logDatabaseError = (operation: string, error: any, query?: string) => {
  logger.error(`Database ${operation} failed: ${error.message}`);
  if (query && process.env.NODE_ENV === 'development') {
    logger.debug(`Query: ${query}`);
  }
  if (error.stack && process.env.NODE_ENV === 'development') {
    logger.debug(error.stack);
  }
};

// Log pour les événements de sécurité
export const logSecurityEvent = (event: string, details: any, severity: 'low' | 'medium' | 'high' = 'medium') => {
  const message = `SECURITY [${severity.toUpperCase()}]: ${event}`;
  
  if (severity === 'high') {
    logger.error(message, details);
  } else if (severity === 'medium') {
    logger.warn(message, details);
  } else {
    logger.info(message, details);
  }
};

export default logger;
