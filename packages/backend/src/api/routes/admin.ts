/**
 * Admin API Routes
 * Handles platform configuration and statistics
 */

import { Router, Request, Response } from 'express';
import { verifyAdminToken } from '../auth';
import { validateBody } from '../validation';
import { asyncHandler, Errors } from '../errors';
import { DatabaseManager } from '../../database/connection';
import { getConfig } from '../../utils/config';
import {
  PlatformConfigResponse,
  UpdatePlatformConfigRequest,
  AdminStatsResponse,
} from '../types';

const router = Router();
const db = DatabaseManager.getInstance();

/**
 * GET /api/admin/config
 * Get current platform configuration
 */
router.get(
  '/config',
  verifyAdminToken,
  asyncHandler(async (_req: Request, res: Response) => {
    const config = getConfig();

    const response: PlatformConfigResponse = {
      maxLtvPercent: config.platform.maxLtvPercent,
      liquidationCheckIntervalMinutes: config.platform.liquidationCheckIntervalMinutes,
      minConfirmations: 6, // Bitcoin standard
    };

    res.json(response);
  })
);

/**
 * PATCH /api/admin/config
 * Update platform configuration
 */
router.patch(
  '/config',
  verifyAdminToken,
  validateBody({
    maxLtvPercent: {
      type: 'number',
      required: false,
      min: 1,
      max: 100,
    },
    liquidationCheckIntervalMinutes: {
      type: 'number',
      required: false,
      min: 1,
      max: 1440, // Max 24 hours
    },
  }),
  asyncHandler(async (req: Request, res: Response) => {
    const { maxLtvPercent, liquidationCheckIntervalMinutes } =
      req.body as UpdatePlatformConfigRequest;

    // Update in database
    if (maxLtvPercent !== undefined) {
      await db.query(
        `INSERT INTO platform_config (key, value)
         VALUES ($1, $2)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
        ['MAX_LTV_PERCENT', maxLtvPercent.toString()]
      );
    }

    if (liquidationCheckIntervalMinutes !== undefined) {
      await db.query(
        `INSERT INTO platform_config (key, value)
         VALUES ($1, $2)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
        ['LIQUIDATION_CHECK_INTERVAL_MINUTES', liquidationCheckIntervalMinutes.toString()]
      );
    }

    const config = getConfig();

    const response: PlatformConfigResponse = {
      maxLtvPercent: maxLtvPercent ?? config.platform.maxLtvPercent,
      liquidationCheckIntervalMinutes:
        liquidationCheckIntervalMinutes ?? config.platform.liquidationCheckIntervalMinutes,
      minConfirmations: 6,
    };

    res.json(response);
  })
);

/**
 * GET /api/admin/stats
 * Get platform statistics
 */
router.get(
  '/stats',
  verifyAdminToken,
  asyncHandler(async (_req: Request, res: Response) => {
    // Fetch stats from database
    const userCountResult = await db.query('SELECT COUNT(*) as count FROM user_accounts');
    const totalUsers = parseInt(userCountResult.rows[0]?.count || '0', 10);

    const vaultCountResult = await db.query('SELECT COUNT(*) as count FROM vaults');
    const totalVaults = parseInt(vaultCountResult.rows[0]?.count || '0', 10);

    const activeLoansResult = await db.query(
      "SELECT COUNT(*) as count FROM loans WHERE status = 'active'"
    );
    const totalActiveLoans = parseInt(activeLoansResult.rows[0]?.count || '0', 10);

    const collateralValueResult = await db.query(
      "SELECT SUM(collateral_value_usd) as total FROM loans WHERE status = 'active'"
    );
    const totalCollateralValue =
      parseFloat(collateralValueResult.rows[0]?.total || '0') || 0;

    const issuedLoansResult = await db.query(
      "SELECT COUNT(*) as count FROM loans WHERE status IN ('active', 'repaid', 'liquidated')"
    );
    const totalIssuedLoans = parseInt(issuedLoansResult.rows[0]?.count || '0', 10);

    const ltvResult = await db.query(
      "SELECT AVG(current_ltv_percent) as avg_ltv FROM loans WHERE status = 'active'"
    );
    const averageLtvPercent = parseFloat(ltvResult.rows[0]?.avg_ltv || '0') || 0;

    const liquidationsResult = await db.query(
      "SELECT COUNT(*) as count FROM liquidation_events WHERE created_at > NOW() - INTERVAL '24 hours'"
    );
    const liquidationEventsLast24h = parseInt(liquidationsResult.rows[0]?.count || '0', 10);

    const response: AdminStatsResponse = {
      totalUsers,
      totalVaults,
      totalActiveLoans,
      totalCollateralValue,
      totalIssuedLoans,
      averageLtvPercent,
      liquidationEventsLast24h,
    };

    res.json(response);
  })
);

/**
 * GET /api/admin/health
 * Check platform health
 */
router.get(
  '/health',
  verifyAdminToken,
  asyncHandler(async (_req: Request, res: Response) => {
    const dbHealthy = await db.healthCheck();

    res.json({
      status: dbHealthy ? 'healthy' : 'unhealthy',
      database: dbHealthy ? 'ok' : 'error',
      timestamp: new Date().toISOString(),
    });
  })
);

export default router;
