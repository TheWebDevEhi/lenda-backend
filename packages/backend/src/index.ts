/**
 * Main Backend Entry Point
 * Initializes and starts the lending platform backend
 */

import express, { Express, Request, Response } from 'express';
import { createServer } from 'http';
import WebSocket from 'ws';
import { DatabaseManager } from './database/connection';
import { getConfig } from './utils/config';
import { Logger } from './utils/logger';
import { VaultService } from './core/vault';
import { LoanService } from './services/loan';
import { BitcoinWatcher } from './services/watcher';
import { RepaymentListener } from './services/repayment-listener';
import { LiquidationEngine } from './services/liquidation-engine';
import { errorHandler } from './api/errors';
import vaultRoutes from './api/routes/vaults';
import loanRoutes from './api/routes/loans';
import adminRoutes from './api/routes/admin';
import authRoutes from './api/routes/auth';
import authEmailRoutes from './api/routes/auth-email';
import mfaRoutes from './api/routes/mfa-email';
import secretsRoutes from './api/routes/secrets';
import oauthRoutes from './api/routes/oauth';
import webhookRoutes from './api/routes/webhooks';
import analyticsRoutes from './api/routes/analytics';
import { SecretsManager } from './security/secrets';
import { WebhookManager } from './webhooks/manager';
import { WebSocketManager } from './websocket/manager';
import { AnalyticsEngine } from './analytics/collector';
import { getMetricsCollector } from './monitoring/prometheus';
import { versionMiddleware } from './api/versioning';

const logger = new Logger('Backend');

async function bootstrap(): Promise<void> {
  try {
    logger.info('Initializing Lenda backend...');

    // Load configuration
    const config = getConfig();
    logger.info('Configuration loaded', {
      environment: config.server.nodeEnv,
      port: config.server.port,
    });

    // Initialize database
    const db = DatabaseManager.getInstance(config.database.url);
    await db.initialize();
    logger.info('Database initialized');

    // Health check
    const isHealthy = await db.healthCheck();
    if (!isHealthy) {
      throw new Error('Database health check failed');
    }

    // Initialize Express app
    const app: Express = express();
    app.use(express.json());

    // Initialize WebSocket server
    const httpServer = createServer(app);
    const wsManager = new WebSocketManager();
    const wss = new WebSocket.Server({ server: httpServer });

    // Health check endpoint
    app.get('/health', (_req: Request, res: Response) => {
      res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        environment: config.server.nodeEnv,
      });
    });

    // API Version middleware
    app.use('/api/v1', versionMiddleware);
    app.use('/api/v2', versionMiddleware);

    // Register API routes
    app.use('/api/auth', authRoutes);
    app.use('/api/auth/email', authEmailRoutes);
    app.use('/api/mfa', mfaRoutes);
    app.use('/api/vaults', vaultRoutes);
    app.use('/api/loans', loanRoutes);
    app.use('/api/admin', adminRoutes);
    app.use('/api/secrets', secretsRoutes);
    app.use('/api/oauth', oauthRoutes);
    app.use('/api/webhooks', webhookRoutes);
    app.use('/api/metrics', analyticsRoutes);
    app.use('/api/analytics', analyticsRoutes);

    // WebSocket handler
    wss.on('connection', (ws: WebSocket, req) => {
      const sessionId = `ws-${Date.now()}-${Math.random()}`;
      const userId = (req as any).user?.id || 'anonymous';

      wsManager.registerConnection(sessionId, userId, ws);

      ws.on('message', (message: string) => {
        try {
          const data = JSON.parse(message);
          if (data.type === 'subscribe') {
            wsManager.subscribe(sessionId, data.channel, data.filters);
          } else if (data.type === 'unsubscribe') {
            wsManager.unsubscribe(sessionId, data.channel);
          }
        } catch (error) {
          logger.warn('Invalid WebSocket message', error);
        }
      });

      ws.on('close', () => {
        wsManager.unregisterConnection(sessionId);
      });

      ws.on('error', (error) => {
        logger.error('WebSocket error', error);
      });
    });

    // Global error handler (must be last)
    app.use(errorHandler);

    // Initialize services
    logger.info('Initializing services...');

    // Initialize metrics collector
    const metricsCollector = getMetricsCollector();
    logger.info('Metrics collector initialized');

    // Initialize webhook manager
    const webhookManager = new WebhookManager();
    logger.info('Webhook manager initialized');

    // Initialize analytics engine
    const analyticsEngine = new AnalyticsEngine();
    logger.info('Analytics engine initialized');

    // Initialize secrets manager
    let secretsManager: SecretsManager | null = null;
    try {
      secretsManager = new SecretsManager();
      logger.info('Secrets manager initialized');
    } catch (error) {
      logger.warn('Secrets manager not fully initialized (MASTER_KEY might be missing)', error);
    }

    // Bitcoin Watcher
    const bitcoinWatcher = new BitcoinWatcher({
      rpcUrl: config.midl.rpcUrl,
      pollIntervalMs: 30000, // Poll every 30 seconds
      minConfirmations: 6,
    });

    // Repayment Listener
    const repaymentListener = new RepaymentListener({
      repaymentAddress: config.arbitrum.repaymentWallet,
      pollIntervalMs: 10000, // Poll every 10 seconds
    });

    // Liquidation Engine
    const liquidationEngine = new LiquidationEngine({
      cronSchedule: `*/${config.platform.liquidationCheckIntervalMinutes} * * * *`,
    });

    // Background job: Auto-rotate secrets
    if (secretsManager) {
      setInterval(async () => {
        try {
          await secretsManager!.autoRotateDueSecrets();
        } catch (error) {
          logger.warn('Auto-rotate secrets failed', error);
        }
      }, 24 * 60 * 60 * 1000); // Daily
    }

    // Background job: Daily analytics report
    const dailyReportTime = new Date();
    dailyReportTime.setHours(0, 0, 0, 0);
    const timeUntilReport = dailyReportTime.getTime() - Date.now();
    const reportInterval = 24 * 60 * 60 * 1000; // 24 hours

    setTimeout(() => {
      analyticsEngine.generateDailyReport();
      setInterval(() => {
        analyticsEngine.generateDailyReport();
      }, reportInterval);
    }, Math.max(0, timeUntilReport));

    logger.info('Background jobs scheduled');

    // Start background services
    logger.info('Starting background services...');
    
    try {
      await bitcoinWatcher.start();
    } catch (error) {
      logger.warn('Bitcoin watcher failed to start (will retry)', error);
    }

    try {
      await repaymentListener.start();
    } catch (error) {
      logger.warn('Repayment listener failed to start (will retry)', error);
    }

    liquidationEngine.start();

    // Start HTTP server with WebSocket support
    const server = httpServer.listen(config.server.port, () => {
      logger.info(`Backend server running on port ${config.server.port}`);
      logger.info(`WebSocket server ready for connections`);
      logger.info('Lenda backend ready');
      logger.info('Phase 4 features enabled: MFA, Webhooks, OAuth2, Analytics, WebSockets');
    });

    // Graceful shutdown
    process.on('SIGTERM', async () => {
      logger.info('SIGTERM received, shutting down gracefully...');
      
      bitcoinWatcher.stop();
      repaymentListener.stop();
      liquidationEngine.stop();
      
      // Close WebSocket connections
      wss.clients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
          client.close(1000, 'Server shutting down');
        }
      });
      
      server.close(async () => {
        await db.close();
        logger.info('Shutdown complete');
        process.exit(0);
      });
    });

    process.on('SIGINT', async () => {
      logger.info('SIGINT received, shutting down gracefully...');
      
      bitcoinWatcher.stop();
      repaymentListener.stop();
      liquidationEngine.stop();
      
      // Close WebSocket connections
      wss.clients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
          client.close(1000, 'Server shutting down');
        }
      });
      
      server.close(async () => {
        await db.close();
        logger.info('Shutdown complete');
        process.exit(0);
      });
    });
  } catch (error) {
    logger.error('Failed to bootstrap backend', error);
    process.exit(1);
  }
}

// Start the backend
bootstrap();
