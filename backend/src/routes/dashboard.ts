import { Router } from 'express';
import { prisma } from '../server';
import { asyncHandler } from '../middleware/errorHandler';
import { requireStaff } from '../middleware/auth';

const router = Router();

/**
 * GET /api/dashboard/stats
 * Récupérer les statistiques principales du dashboard
 */
router.get('/stats', requireStaff, asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;

  // Définir la période par défaut (30 derniers jours)
  const defaultEndDate = new Date();
  const defaultStartDate = new Date();
  defaultStartDate.setDate(defaultStartDate.getDate() - 30);

  const periodStart = startDate ? new Date(startDate as string) : defaultStartDate;
  const periodEnd = endDate ? new Date(endDate as string) : defaultEndDate;

  // Statistiques des ventes
  const salesStats = await prisma.sale.aggregate({
    where: {
      status: 'COMPLETED',
      saleDate: {
        gte: periodStart,
        lte: periodEnd,
      },
    },
    _sum: {
      totalAmount: true,
      amountPaidCash: true,
      amountPaidCredit: true,
    },
    _count: true,
    _avg: {
      totalAmount: true,
    },
  });

  // Statistiques des clients
  const clientsStats = await prisma.client.aggregate({
    where: {
      isActive: true,
    },
    _count: true,
    _sum: {
      creditBalance: true,
    },
  });

  // Nombre de clients avec crédit
  const clientsWithCredit = await prisma.client.count({
    where: {
      isActive: true,
      creditBalance: { gt: 0 },
    },
  });

  // Statistiques des produits
  const productsStats = await prisma.product.aggregate({
    where: {
      isActive: true,
    },
    _count: true,
  });

  // Produits en rupture de stock
  const lowStockProducts = await prisma.$queryRaw<Array<{ count: bigint }>>`
    SELECT COUNT(*) as count
    FROM products 
    WHERE "isActive" = true AND stock <= "alertThreshold"
  `;

  // Ventes d'aujourd'hui
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);

  const todaySales = await prisma.sale.aggregate({
    where: {
      status: 'COMPLETED',
      saleDate: {
        gte: todayStart,
        lte: todayEnd,
      },
    },
    _sum: {
      totalAmount: true,
    },
    _count: true,
  });

  // Ventes d'hier pour comparaison
  const yesterdayStart = new Date(todayStart);
  yesterdayStart.setDate(yesterdayStart.getDate() - 1);
  const yesterdayEnd = new Date(todayEnd);
  yesterdayEnd.setDate(yesterdayEnd.getDate() - 1);

  const yesterdaySales = await prisma.sale.aggregate({
    where: {
      status: 'COMPLETED',
      saleDate: {
        gte: yesterdayStart,
        lte: yesterdayEnd,
      },
    },
    _sum: {
      totalAmount: true,
    },
    _count: true,
  });

  // Calculer les pourcentages de changement
  const calculatePercentageChange = (current: number, previous: number) => {
    if (previous === 0) return current > 0 ? 100 : 0;
    return ((current - previous) / previous) * 100;
  };

  const todayAmount = todaySales._sum.totalAmount || 0;
  const yesterdayAmount = yesterdaySales._sum.totalAmount || 0;
  const revenueChange = calculatePercentageChange(todayAmount, yesterdayAmount);

  const todayCount = todaySales._count;
  const yesterdayCount = yesterdaySales._count;
  const salesCountChange = calculatePercentageChange(todayCount, yesterdayCount);

  res.json({
    success: true,
    data: {
      period: {
        startDate: periodStart,
        endDate: periodEnd,
      },
      sales: {
        total: salesStats._count,
        totalAmount: salesStats._sum.totalAmount || 0,
        cashAmount: salesStats._sum.amountPaidCash || 0,
        creditAmount: salesStats._sum.amountPaidCredit || 0,
        averageAmount: salesStats._avg.totalAmount || 0,
      },
      today: {
        sales: todayCount,
        amount: todayAmount,
        salesChange: salesCountChange,
        revenueChange: revenueChange,
      },
      clients: {
        total: clientsStats._count,
        withCredit: clientsWithCredit,
        totalCreditBalance: clientsStats._sum.creditBalance || 0,
      },
      products: {
        total: productsStats._count,
        lowStock: Number(lowStockProducts[0]?.count || 0),
      },
    },
  });
}));

/**
 * GET /api/dashboard/top-products
 * Récupérer les produits les plus vendus et les plus rentables
 */
router.get('/top-products', requireStaff, asyncHandler(async (req, res) => {
  const { startDate, endDate, limit = 10 } = req.query;

  // Définir la période par défaut (30 derniers jours)
  const defaultEndDate = new Date();
  const defaultStartDate = new Date();
  defaultStartDate.setDate(defaultStartDate.getDate() - 30);

  const periodStart = startDate ? new Date(startDate as string) : defaultStartDate;
  const periodEnd = endDate ? new Date(endDate as string) : defaultEndDate;

  // Produits les plus vendus (par quantité)
  const topSellingProducts = await prisma.$queryRaw`
    SELECT 
      p.id,
      p.name,
      p.barcode,
      p.category,
      p."priceRetail",
      SUM(si.quantity) as total_quantity,
      COUNT(DISTINCT si."saleId") as sales_count,
      SUM(si."totalPrice") as total_revenue
    FROM products p
    INNER JOIN sale_items si ON p.id = si."productId"
    INNER JOIN sales s ON si."saleId" = s.id
    WHERE s.status = 'COMPLETED'
      AND s."saleDate" >= ${periodStart}
      AND s."saleDate" <= ${periodEnd}
      AND p."isActive" = true
    GROUP BY p.id, p.name, p.barcode, p.category, p."priceRetail"
    ORDER BY total_quantity DESC
    LIMIT ${Number(limit)}
  `;

  // Produits les plus rentables
  const topProfitableProducts = await prisma.$queryRaw`
    SELECT 
      p.id,
      p.name,
      p.barcode,
      p.category,
      p."priceRetail",
      p."purchasePrice",
      SUM(si.quantity) as total_quantity,
      SUM(si."totalPrice") as total_revenue,
      SUM(si.quantity * p."purchasePrice") as total_cost,
      SUM(si."totalPrice" - (si.quantity * p."purchasePrice")) as total_profit,
      ROUND(
        (SUM(si."totalPrice" - (si.quantity * p."purchasePrice")) / SUM(si."totalPrice")) * 100, 
        2
      ) as profit_margin
    FROM products p
    INNER JOIN sale_items si ON p.id = si."productId"
    INNER JOIN sales s ON si."saleId" = s.id
    WHERE s.status = 'COMPLETED'
      AND s."saleDate" >= ${periodStart}
      AND s."saleDate" <= ${periodEnd}
      AND p."isActive" = true
    GROUP BY p.id, p.name, p.barcode, p.category, p."priceRetail", p."purchasePrice"
    ORDER BY total_profit DESC
    LIMIT ${Number(limit)}
  `;

  res.json({
    success: true,
    data: {
      period: {
        startDate: periodStart,
        endDate: periodEnd,
      },
      topSelling: topSellingProducts,
      topProfitable: topProfitableProducts,
    },
  });
}));

/**
 * GET /api/dashboard/sales-chart
 * Récupérer les données pour le graphique des ventes
 */
router.get('/sales-chart', requireStaff, asyncHandler(async (req, res) => {
  const { period = '7d' } = req.query;

  let days = 7;
  let groupBy = 'day';

  switch (period) {
    case '7d':
      days = 7;
      groupBy = 'day';
      break;
    case '30d':
      days = 30;
      groupBy = 'day';
      break;
    case '3m':
      days = 90;
      groupBy = 'week';
      break;
    case '1y':
      days = 365;
      groupBy = 'month';
      break;
  }

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  let salesData;

  if (groupBy === 'day') {
    salesData = await prisma.$queryRaw`
      SELECT 
        DATE("saleDate") as date,
        COUNT(*) as sales_count,
        SUM("totalAmount") as total_amount,
        SUM("amountPaidCash") as cash_amount,
        SUM("amountPaidCredit") as credit_amount
      FROM sales 
      WHERE status = 'COMPLETED' 
        AND "saleDate" >= ${startDate}
      GROUP BY DATE("saleDate")
      ORDER BY date ASC
    `;
  } else if (groupBy === 'week') {
    salesData = await prisma.$queryRaw`
      SELECT 
        DATE_TRUNC('week', "saleDate") as date,
        COUNT(*) as sales_count,
        SUM("totalAmount") as total_amount,
        SUM("amountPaidCash") as cash_amount,
        SUM("amountPaidCredit") as credit_amount
      FROM sales 
      WHERE status = 'COMPLETED' 
        AND "saleDate" >= ${startDate}
      GROUP BY DATE_TRUNC('week', "saleDate")
      ORDER BY date ASC
    `;
  } else {
    salesData = await prisma.$queryRaw`
      SELECT 
        DATE_TRUNC('month', "saleDate") as date,
        COUNT(*) as sales_count,
        SUM("totalAmount") as total_amount,
        SUM("amountPaidCash") as cash_amount,
        SUM("amountPaidCredit") as credit_amount
      FROM sales 
      WHERE status = 'COMPLETED' 
        AND "saleDate" >= ${startDate}
      GROUP BY DATE_TRUNC('month', "saleDate")
      ORDER BY date ASC
    `;
  }

  res.json({
    success: true,
    data: {
      period,
      groupBy,
      startDate,
      salesData,
    },
  });
}));

/**
 * GET /api/dashboard/recent-activities
 * Récupérer les activités récentes
 */
router.get('/recent-activities', requireStaff, asyncHandler(async (req, res) => {
  const { limit = 20 } = req.query;

  // Ventes récentes
  const recentSales = await prisma.sale.findMany({
    where: {
      status: 'COMPLETED',
    },
    take: Number(limit),
    orderBy: { saleDate: 'desc' },
    select: {
      id: true,
      ticketNumber: true,
      totalAmount: true,
      saleDate: true,
      paymentMethod: true,
      client: {
        select: {
          name: true,
        },
      },
      user: {
        select: {
          username: true,
        },
      },
      _count: {
        select: {
          items: true,
        },
      },
    },
  });

  // Nouveaux clients récents
  const recentClients = await prisma.client.findMany({
    where: {
      isActive: true,
    },
    take: 10,
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      name: true,
      phone: true,
      createdAt: true,
      creditBalance: true,
    },
  });

  // Produits récemment ajoutés
  const recentProducts = await prisma.product.findMany({
    where: {
      isActive: true,
    },
    take: 10,
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      name: true,
      barcode: true,
      priceRetail: true,
      stock: true,
      createdAt: true,
    },
  });

  res.json({
    success: true,
    data: {
      recentSales,
      recentClients,
      recentProducts,
    },
  });
}));

export default router;
