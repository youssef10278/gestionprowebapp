import Joi from 'joi';

// ===== SCHÉMAS DE VALIDATION AUTHENTIFICATION =====

export const validateLogin = (data: any) => {
  const schema = Joi.object({
    username: Joi.string()
      .alphanum()
      .min(3)
      .max(30)
      .required()
      .messages({
        'string.alphanum': 'Le nom d\'utilisateur ne peut contenir que des lettres et des chiffres',
        'string.min': 'Le nom d\'utilisateur doit contenir au moins 3 caractères',
        'string.max': 'Le nom d\'utilisateur ne peut pas dépasser 30 caractères',
        'any.required': 'Le nom d\'utilisateur est requis',
      }),
    password: Joi.string()
      .min(6)
      .required()
      .messages({
        'string.min': 'Le mot de passe doit contenir au moins 6 caractères',
        'any.required': 'Le mot de passe est requis',
      }),
  });

  return schema.validate(data);
};

export const validateRegister = (data: any) => {
  const schema = Joi.object({
    username: Joi.string()
      .alphanum()
      .min(3)
      .max(30)
      .required()
      .messages({
        'string.alphanum': 'Le nom d\'utilisateur ne peut contenir que des lettres et des chiffres',
        'string.min': 'Le nom d\'utilisateur doit contenir au moins 3 caractères',
        'string.max': 'Le nom d\'utilisateur ne peut pas dépasser 30 caractères',
        'any.required': 'Le nom d\'utilisateur est requis',
      }),
    password: Joi.string()
      .min(8)
      .pattern(new RegExp('^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])'))
      .required()
      .messages({
        'string.min': 'Le mot de passe doit contenir au moins 8 caractères',
        'string.pattern.base': 'Le mot de passe doit contenir au moins une minuscule, une majuscule et un chiffre',
        'any.required': 'Le mot de passe est requis',
      }),
    role: Joi.string()
      .valid('PROPRIETAIRE', 'VENDEUR')
      .default('VENDEUR')
      .messages({
        'any.only': 'Le rôle doit être PROPRIETAIRE ou VENDEUR',
      }),
  });

  return schema.validate(data);
};

// ===== SCHÉMAS DE VALIDATION PRODUITS =====

export const validateProduct = (data: any) => {
  const schema = Joi.object({
    barcode: Joi.string()
      .allow(null, '')
      .max(50)
      .messages({
        'string.max': 'Le code-barres ne peut pas dépasser 50 caractères',
      }),
    name: Joi.string()
      .min(1)
      .max(255)
      .required()
      .messages({
        'string.min': 'Le nom du produit est requis',
        'string.max': 'Le nom du produit ne peut pas dépasser 255 caractères',
        'any.required': 'Le nom du produit est requis',
      }),
    purchasePrice: Joi.number()
      .min(0)
      .default(0)
      .messages({
        'number.min': 'Le prix d\'achat ne peut pas être négatif',
      }),
    priceRetail: Joi.number()
      .min(0)
      .required()
      .messages({
        'number.min': 'Le prix de vente ne peut pas être négatif',
        'any.required': 'Le prix de vente est requis',
      }),
    priceWholesale: Joi.number()
      .min(0)
      .required()
      .messages({
        'number.min': 'Le prix de gros ne peut pas être négatif',
        'any.required': 'Le prix de gros est requis',
      }),
    priceCarton: Joi.number()
      .min(0)
      .default(0)
      .messages({
        'number.min': 'Le prix du carton ne peut pas être négatif',
      }),
    stock: Joi.number()
      .integer()
      .min(0)
      .default(0)
      .messages({
        'number.integer': 'Le stock doit être un nombre entier',
        'number.min': 'Le stock ne peut pas être négatif',
      }),
    alertThreshold: Joi.number()
      .integer()
      .min(0)
      .default(0)
      .messages({
        'number.integer': 'Le seuil d\'alerte doit être un nombre entier',
        'number.min': 'Le seuil d\'alerte ne peut pas être négatif',
      }),
    piecesPerCarton: Joi.number()
      .integer()
      .min(0)
      .default(0)
      .messages({
        'number.integer': 'Le nombre de pièces par carton doit être un nombre entier',
        'number.min': 'Le nombre de pièces par carton ne peut pas être négatif',
      }),
    category: Joi.string()
      .allow(null, '')
      .max(100)
      .messages({
        'string.max': 'La catégorie ne peut pas dépasser 100 caractères',
      }),
    imagePath: Joi.string()
      .allow(null, '')
      .max(500)
      .messages({
        'string.max': 'Le chemin de l\'image ne peut pas dépasser 500 caractères',
      }),
  });

  return schema.validate(data);
};

// ===== SCHÉMAS DE VALIDATION CLIENTS =====

export const validateClient = (data: any) => {
  const schema = Joi.object({
    name: Joi.string()
      .min(1)
      .max(255)
      .required()
      .messages({
        'string.min': 'Le nom du client est requis',
        'string.max': 'Le nom du client ne peut pas dépasser 255 caractères',
        'any.required': 'Le nom du client est requis',
      }),
    phone: Joi.string()
      .allow(null, '')
      .pattern(/^[0-9+\-\s()]+$/)
      .max(20)
      .messages({
        'string.pattern.base': 'Le numéro de téléphone n\'est pas valide',
        'string.max': 'Le numéro de téléphone ne peut pas dépasser 20 caractères',
      }),
    address: Joi.string()
      .allow(null, '')
      .max(500)
      .messages({
        'string.max': 'L\'adresse ne peut pas dépasser 500 caractères',
      }),
    creditBalance: Joi.number()
      .default(0)
      .messages({
        'number.base': 'Le solde crédit doit être un nombre',
      }),
    ice: Joi.string()
      .allow(null, '')
      .max(50)
      .messages({
        'string.max': 'L\'ICE ne peut pas dépasser 50 caractères',
      }),
  });

  return schema.validate(data);
};

// ===== SCHÉMAS DE VALIDATION VENTES =====

export const validateSale = (data: any) => {
  const schema = Joi.object({
    clientId: Joi.string()
      .allow(null)
      .messages({
        'string.base': 'L\'ID client doit être une chaîne',
      }),
    items: Joi.array()
      .items(
        Joi.object({
          productId: Joi.string()
            .required()
            .messages({
              'any.required': 'L\'ID produit est requis',
            }),
          quantity: Joi.number()
            .integer()
            .min(1)
            .required()
            .messages({
              'number.integer': 'La quantité doit être un nombre entier',
              'number.min': 'La quantité doit être au moins 1',
              'any.required': 'La quantité est requise',
            }),
          unitPrice: Joi.number()
            .min(0)
            .required()
            .messages({
              'number.min': 'Le prix unitaire ne peut pas être négatif',
              'any.required': 'Le prix unitaire est requis',
            }),
        })
      )
      .min(1)
      .required()
      .messages({
        'array.min': 'Au moins un article est requis',
        'any.required': 'Les articles sont requis',
      }),
    paymentMethod: Joi.string()
      .valid('CASH', 'CHECK', 'CREDIT', 'MIXED')
      .default('CASH')
      .messages({
        'any.only': 'Méthode de paiement invalide',
      }),
    amountPaidCash: Joi.number()
      .min(0)
      .default(0)
      .messages({
        'number.min': 'Le montant payé en espèces ne peut pas être négatif',
      }),
    amountPaidCredit: Joi.number()
      .min(0)
      .default(0)
      .messages({
        'number.min': 'Le montant payé à crédit ne peut pas être négatif',
      }),
  });

  return schema.validate(data);
};

// ===== SCHÉMAS DE VALIDATION FACTURES =====

export const validateInvoice = (data: any) => {
  const schema = Joi.object({
    clientName: Joi.string()
      .allow(null, '')
      .max(255)
      .messages({
        'string.max': 'Le nom du client ne peut pas dépasser 255 caractères',
      }),
    clientAddress: Joi.string()
      .allow(null, '')
      .max(500)
      .messages({
        'string.max': 'L\'adresse du client ne peut pas dépasser 500 caractères',
      }),
    clientPhone: Joi.string()
      .allow(null, '')
      .max(20)
      .messages({
        'string.max': 'Le téléphone du client ne peut pas dépasser 20 caractères',
      }),
    clientIce: Joi.string()
      .allow(null, '')
      .max(50)
      .messages({
        'string.max': 'L\'ICE du client ne peut pas dépasser 50 caractères',
      }),
    tvaRate: Joi.number()
      .min(0)
      .max(100)
      .default(20)
      .messages({
        'number.min': 'Le taux de TVA ne peut pas être négatif',
        'number.max': 'Le taux de TVA ne peut pas dépasser 100%',
      }),
    items: Joi.array()
      .items(
        Joi.object({
          description: Joi.string()
            .min(1)
            .max(255)
            .required()
            .messages({
              'string.min': 'La description est requise',
              'string.max': 'La description ne peut pas dépasser 255 caractères',
              'any.required': 'La description est requise',
            }),
          quantity: Joi.number()
            .integer()
            .min(1)
            .required()
            .messages({
              'number.integer': 'La quantité doit être un nombre entier',
              'number.min': 'La quantité doit être au moins 1',
              'any.required': 'La quantité est requise',
            }),
          unitPrice: Joi.number()
            .min(0)
            .required()
            .messages({
              'number.min': 'Le prix unitaire ne peut pas être négatif',
              'any.required': 'Le prix unitaire est requis',
            }),
          unit: Joi.string()
            .max(20)
            .default('piece')
            .messages({
              'string.max': 'L\'unité ne peut pas dépasser 20 caractères',
            }),
        })
      )
      .min(1)
      .required()
      .messages({
        'array.min': 'Au moins un article est requis',
        'any.required': 'Les articles sont requis',
      }),
  });

  return schema.validate(data);
};

// ===== UTILITAIRES DE VALIDATION =====

export const validateId = (id: string) => {
  const schema = Joi.string().required();
  return schema.validate(id);
};

export const validatePagination = (data: any) => {
  const schema = Joi.object({
    page: Joi.number()
      .integer()
      .min(1)
      .default(1)
      .messages({
        'number.integer': 'La page doit être un nombre entier',
        'number.min': 'La page doit être au moins 1',
      }),
    limit: Joi.number()
      .integer()
      .min(1)
      .max(100)
      .default(20)
      .messages({
        'number.integer': 'La limite doit être un nombre entier',
        'number.min': 'La limite doit être au moins 1',
        'number.max': 'La limite ne peut pas dépasser 100',
      }),
  });

  return schema.validate(data);
};
