import { Router } from 'express';
import { prisma } from '../server';
import { asyncHandler, createError } from '../middleware/errorHandler';
import { requireStaff, requireOwner } from '../middleware/auth';
import { logger } from '../utils/logger';

const router = Router();

/**
 * GET /api/settings
 * Récupérer tous les paramètres
 */
router.get('/', requireStaff, asyncHandler(async (req, res) => {
  const settings = await prisma.setting.findMany({
    orderBy: { key: 'asc' },
  });

  // Convertir en objet pour faciliter l'utilisation côté client
  const settingsObject = settings.reduce((acc, setting) => {
    acc[setting.key] = setting.value;
    return acc;
  }, {} as Record<string, string>);

  res.json({
    success: true,
    data: settingsObject,
  });
}));

/**
 * GET /api/settings/:key
 * Récupérer un paramètre spécifique
 */
router.get('/:key', requireStaff, asyncHandler(async (req, res) => {
  const { key } = req.params;

  const setting = await prisma.setting.findUnique({
    where: { key },
  });

  if (!setting) {
    throw createError('Paramètre non trouvé', 404);
  }

  res.json({
    success: true,
    data: {
      key: setting.key,
      value: setting.value,
      updatedAt: setting.updatedAt,
    },
  });
}));

/**
 * POST /api/settings
 * Créer ou mettre à jour plusieurs paramètres
 */
router.post('/', requireOwner, asyncHandler(async (req, res) => {
  const settings = req.body;

  if (!settings || typeof settings !== 'object') {
    return res.status(400).json({
      success: false,
      message: 'Format de paramètres invalide',
    });
  }

  const updatedSettings = [];

  // Traiter chaque paramètre
  for (const [key, value] of Object.entries(settings)) {
    if (typeof value !== 'string') {
      return res.status(400).json({
        success: false,
        message: `La valeur du paramètre "${key}" doit être une chaîne`,
      });
    }

    const setting = await prisma.setting.upsert({
      where: { key },
      update: { value },
      create: { key, value },
    });

    updatedSettings.push(setting);
  }

  logger.info(`Settings updated: ${Object.keys(settings).join(', ')} by user ${req.user?.username}`);

  res.json({
    success: true,
    message: 'Paramètres mis à jour avec succès',
    data: updatedSettings,
  });
}));

/**
 * PUT /api/settings/:key
 * Mettre à jour un paramètre spécifique
 */
router.put('/:key', requireOwner, asyncHandler(async (req, res) => {
  const { key } = req.params;
  const { value } = req.body;

  if (value === undefined || typeof value !== 'string') {
    return res.status(400).json({
      success: false,
      message: 'Valeur requise et doit être une chaîne',
    });
  }

  const setting = await prisma.setting.upsert({
    where: { key },
    update: { value },
    create: { key, value },
  });

  logger.info(`Setting updated: ${key} = ${value} by user ${req.user?.username}`);

  res.json({
    success: true,
    message: 'Paramètre mis à jour avec succès',
    data: setting,
  });
}));

/**
 * DELETE /api/settings/:key
 * Supprimer un paramètre
 */
router.delete('/:key', requireOwner, asyncHandler(async (req, res) => {
  const { key } = req.params;

  const setting = await prisma.setting.findUnique({
    where: { key },
  });

  if (!setting) {
    throw createError('Paramètre non trouvé', 404);
  }

  await prisma.setting.delete({
    where: { key },
  });

  logger.info(`Setting deleted: ${key} by user ${req.user?.username}`);

  res.json({
    success: true,
    message: 'Paramètre supprimé avec succès',
  });
}));

/**
 * GET /api/settings/company/info
 * Récupérer les informations de l'entreprise
 */
router.get('/company/info', requireStaff, asyncHandler(async (req, res) => {
  const companyKeys = [
    'company_name',
    'company_address',
    'company_phone',
    'company_email',
    'company_website',
    'company_ice',
    'company_rc',
    'company_patente',
    'company_cnss',
    'company_logo',
  ];

  const settings = await prisma.setting.findMany({
    where: {
      key: { in: companyKeys },
    },
  });

  const companyInfo = settings.reduce((acc, setting) => {
    acc[setting.key] = setting.value;
    return acc;
  }, {} as Record<string, string>);

  res.json({
    success: true,
    data: companyInfo,
  });
}));

/**
 * POST /api/settings/company/info
 * Mettre à jour les informations de l'entreprise
 */
router.post('/company/info', requireOwner, asyncHandler(async (req, res) => {
  const {
    company_name,
    company_address,
    company_phone,
    company_email,
    company_website,
    company_ice,
    company_rc,
    company_patente,
    company_cnss,
    company_logo,
  } = req.body;

  const companySettings = {
    company_name: company_name || '',
    company_address: company_address || '',
    company_phone: company_phone || '',
    company_email: company_email || '',
    company_website: company_website || '',
    company_ice: company_ice || '',
    company_rc: company_rc || '',
    company_patente: company_patente || '',
    company_cnss: company_cnss || '',
    company_logo: company_logo || '',
  };

  const updatedSettings = [];

  for (const [key, value] of Object.entries(companySettings)) {
    const setting = await prisma.setting.upsert({
      where: { key },
      update: { value },
      create: { key, value },
    });

    updatedSettings.push(setting);
  }

  logger.info(`Company info updated by user ${req.user?.username}`);

  res.json({
    success: true,
    message: 'Informations de l\'entreprise mises à jour avec succès',
    data: updatedSettings,
  });
}));

/**
 * GET /api/settings/pos/config
 * Récupérer la configuration de la caisse
 */
router.get('/pos/config', requireStaff, asyncHandler(async (req, res) => {
  const posKeys = [
    'pos_receipt_header',
    'pos_receipt_footer',
    'pos_auto_print',
    'pos_default_payment_method',
    'pos_allow_negative_stock',
    'pos_barcode_scanner_enabled',
    'pos_sound_enabled',
    'pos_theme',
    'pos_language',
  ];

  const settings = await prisma.setting.findMany({
    where: {
      key: { in: posKeys },
    },
  });

  const posConfig = settings.reduce((acc, setting) => {
    acc[setting.key] = setting.value;
    return acc;
  }, {} as Record<string, string>);

  // Valeurs par défaut si les paramètres n'existent pas
  const defaultConfig = {
    pos_receipt_header: 'Merci pour votre achat',
    pos_receipt_footer: 'À bientôt !',
    pos_auto_print: 'false',
    pos_default_payment_method: 'CASH',
    pos_allow_negative_stock: 'false',
    pos_barcode_scanner_enabled: 'true',
    pos_sound_enabled: 'true',
    pos_theme: 'light',
    pos_language: 'fr',
  };

  const finalConfig = { ...defaultConfig, ...posConfig };

  res.json({
    success: true,
    data: finalConfig,
  });
}));

/**
 * POST /api/settings/pos/config
 * Mettre à jour la configuration de la caisse
 */
router.post('/pos/config', requireOwner, asyncHandler(async (req, res) => {
  const {
    pos_receipt_header,
    pos_receipt_footer,
    pos_auto_print,
    pos_default_payment_method,
    pos_allow_negative_stock,
    pos_barcode_scanner_enabled,
    pos_sound_enabled,
    pos_theme,
    pos_language,
  } = req.body;

  const posSettings = {
    pos_receipt_header: pos_receipt_header || 'Merci pour votre achat',
    pos_receipt_footer: pos_receipt_footer || 'À bientôt !',
    pos_auto_print: pos_auto_print || 'false',
    pos_default_payment_method: pos_default_payment_method || 'CASH',
    pos_allow_negative_stock: pos_allow_negative_stock || 'false',
    pos_barcode_scanner_enabled: pos_barcode_scanner_enabled || 'true',
    pos_sound_enabled: pos_sound_enabled || 'true',
    pos_theme: pos_theme || 'light',
    pos_language: pos_language || 'fr',
  };

  const updatedSettings = [];

  for (const [key, value] of Object.entries(posSettings)) {
    const setting = await prisma.setting.upsert({
      where: { key },
      update: { value },
      create: { key, value },
    });

    updatedSettings.push(setting);
  }

  logger.info(`POS config updated by user ${req.user?.username}`);

  res.json({
    success: true,
    message: 'Configuration de la caisse mise à jour avec succès',
    data: updatedSettings,
  });
}));

/**
 * POST /api/settings/reset
 * Réinitialiser tous les paramètres aux valeurs par défaut
 */
router.post('/reset', requireOwner, asyncHandler(async (req, res) => {
  const { confirm } = req.body;

  if (confirm !== 'RESET_ALL_SETTINGS') {
    return res.status(400).json({
      success: false,
      message: 'Confirmation requise pour réinitialiser les paramètres',
    });
  }

  // Supprimer tous les paramètres existants
  await prisma.setting.deleteMany({});

  // Créer les paramètres par défaut
  const defaultSettings = [
    { key: 'company_name', value: 'Mon Entreprise' },
    { key: 'company_address', value: '' },
    { key: 'company_phone', value: '' },
    { key: 'company_email', value: '' },
    { key: 'pos_receipt_header', value: 'Merci pour votre achat' },
    { key: 'pos_receipt_footer', value: 'À bientôt !' },
    { key: 'pos_auto_print', value: 'false' },
    { key: 'pos_default_payment_method', value: 'CASH' },
    { key: 'pos_allow_negative_stock', value: 'false' },
    { key: 'pos_barcode_scanner_enabled', value: 'true' },
    { key: 'pos_sound_enabled', value: 'true' },
    { key: 'pos_theme', value: 'light' },
    { key: 'pos_language', value: 'fr' },
  ];

  await prisma.setting.createMany({
    data: defaultSettings,
  });

  logger.info(`All settings reset to default by user ${req.user?.username}`);

  res.json({
    success: true,
    message: 'Paramètres réinitialisés aux valeurs par défaut',
    data: defaultSettings,
  });
}));

export default router;
