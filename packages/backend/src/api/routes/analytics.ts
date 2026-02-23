/**
 * API Routes for Monitoring & Analytics
 */

import { Router, Request, Response } from 'express';
import { getMetricsCollector } from '../../monitoring/prometheus';
import { AnalyticsEngine } from '../../analytics/collector';
import { errorHandler } from '../../api/errors';

const router = Router();
const metricsCollector = getMetricsCollector();
const analyticsEngine = new AnalyticsEngine();

/**
 * GET /api/metrics/prometheus
 * Export metrics in Prometheus format
 */
router.get('/prometheus', (req: Request, res: Response) => {
  try {
    const metricsText = metricsCollector.getMetricsText();
    res.setHeader('Content-Type', 'text/plain');
    res.send(metricsText);
  } catch (error) {
    errorHandler(error, req, res);
  }
});

/**
 * GET /api/metrics/json
 * Get metrics as JSON
 */
router.get('/json', (req: Request, res: Response) => {
  try {
    const metricsJson = metricsCollector.getMetricsJSON();
    res.json({
      success: true,
      data: metricsJson,
    });
  } catch (error) {
    errorHandler(error, req, res);
  }
});

/**
 * GET /api/metrics/summary
 * Get metrics summary
 */
router.get('/summary', (req: Request, res: Response) => {
  try {
    const summary = metricsCollector.getSummaryStatistics();
    res.json({
      success: true,
      data: summary,
    });
  } catch (error) {
    errorHandler(error, req, res);
  }
});

/**
 * GET /api/analytics/users
 * Get user analytics
 */
router.get('/users', async (req: Request, res: Response) => {
  try {
    const { timeframe = 'week' } = req.query;
    const userAnalytics = await analyticsEngine.getUserAnalytics(timeframe as any);

    res.json({
      success: true,
      data: userAnalytics,
    });
  } catch (error) {
    errorHandler(error, req, res);
  }
});

/**
 * GET /api/analytics/loans
 * Get loan analytics
 */
router.get('/loans', async (req: Request, res: Response) => {
  try {
    const { timeframe = 'week' } = req.query;
    const loanAnalytics = await analyticsEngine.getLoanAnalytics(timeframe as any);

    res.json({
      success: true,
      data: loanAnalytics,
    });
  } catch (error) {
    errorHandler(error, req, res);
  }
});

/**
 * GET /api/analytics/liquidations
 * Get liquidation analytics
 */
router.get('/liquidations', async (req: Request, res: Response) => {
  try {
    const liquidationAnalytics = await analyticsEngine.getLiquidationAnalytics();

    res.json({
      success: true,
      data: liquidationAnalytics,
    });
  } catch (error) {
    errorHandler(error, req, res);
  }
});

/**
 * POST /api/analytics/report/daily
 * Generate and save daily report (admin only)
 */
router.post('/report/daily', async (req: Request, res: Response) => {
  try {
    const userRole = (req.user as any)?.role;
    if (userRole !== 'admin') {
      return res.status(403).json({
        success: false,
        error: 'Admin permission required',
      });
    }

    await analyticsEngine.generateDailyReport();

    res.json({
      success: true,
      message: 'Daily report generated',
    });
  } catch (error) {
    errorHandler(error, req, res);
  }
});

/**
 * POST /api/analytics/cache/clear
 * Clear analytics cache (admin only)
 */
router.post('/cache/clear', (req: Request, res: Response) => {
  try {
    const userRole = (req.user as any)?.role;
    if (userRole !== 'admin') {
      return res.status(403).json({
        success: false,
        error: 'Admin permission required',
      });
    }

    analyticsEngine.clearCache();

    res.json({
      success: true,
      message: 'Analytics cache cleared',
    });
  } catch (error) {
    errorHandler(error, req, res);
  }
});

export default router;
