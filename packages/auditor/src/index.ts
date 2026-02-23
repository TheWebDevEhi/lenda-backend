/**
 * Auditor Microservice
 * Independent service for liquidation verification and co-signing
 * This service runs on an isolated server with its own Key C (third multisig key)
 */

import express, { Express, Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { Logger } from '../utils/logger';
import { AuditorService } from './auditor-service';

const logger = new Logger('Auditor');

// JWT verification middleware
function verifyAuditorToken(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    res.status(401).json({ error: 'Missing authorization header' });
    return;
  }

  const token = authHeader.split(' ')[1];
  if (!token) {
    res.status(401).json({ error: 'Invalid authorization header' });
    return;
  }

  try {
    const secret = process.env.JWT_SECRET || 'change_in_production';
    jwt.verify(token, secret);
    next();
  } catch (error) {
    res.status(403).json({ error: 'Invalid or expired token' });
  }
}

async function bootstrap(): Promise<void> {
  try {
    logger.info('Initializing Auditor microservice...');

    // Initialize the auditor service
    const auditorService = new AuditorService();
    await auditorService.initialize();

    // Create Express app
    const app: Express = express();
    app.use(express.json());

    // Health check (no auth required)
    app.get('/health', (_req: Request, res: Response) => {
      res.json({
        status: 'ok',
        service: 'auditor',
        timestamp: new Date().toISOString(),
      });
    });

    // Liquidation signing endpoint
    app.post(
      '/api/sign-liquidation',
      verifyAuditorToken,
      async (req: Request, res: Response) => {
        try {
          const { loanId, liquidationEventId, psbtHex, collateralUtxo, collateralValue } = req.body;

          if (!loanId || !liquidationEventId || !psbtHex) {
            res.status(400).json({ error: 'Missing required fields' });
            return;
          }

          // Verify liquidation condition independently
          const verificationResult = await auditorService.verifyLiquidation(
            loanId,
            collateralUtxo,
            collateralValue
          );

          if (!verificationResult.isValid) {
            logger.warn(`Liquidation verification failed for loan ${loanId}`, verificationResult);
            res.status(400).json({
              error: 'Liquidation condition not met',
              details: verificationResult.reason,
            });
            return;
          }

          // Sign the PSBT with Key C
          const signedPsbt = await auditorService.signPsbt(psbtHex);

          res.json({
            loanId,
            liquidationEventId,
            signedPsbt,
            signedAt: new Date().toISOString(),
            signatureCount: 2, // Indicates we've added one signature
          });
        } catch (error) {
          logger.error('Error processing liquidation signing request', error);
          res.status(500).json({ error: 'Internal server error' });
        }
      }
    );

    // Verification endpoint (for health checks and monitoring)
    app.post(
      '/api/verify-liquidation',
      verifyAuditorToken,
      async (req: Request, res: Response) => {
        try {
          const { loanId, collateralUtxo, collateralValue } = req.body;

          if (!loanId || !collateralUtxo) {
            res.status(400).json({ error: 'Missing required fields' });
            return;
          }

          const verificationResult = await auditorService.verifyLiquidation(
            loanId,
            collateralUtxo,
            collateralValue || 0
          );

          res.json(verificationResult);
        } catch (error) {
          logger.error('Error verifying liquidation', error);
          res.status(500).json({ error: 'Internal server error' });
        }
      }
    );

    // Start server
    const port = process.env.PORT || 3001;
    const server = app.listen(port, () => {
      logger.info(`Auditor microservice running on port ${port}`);
      logger.info('Auditor ready for liquidation requests');
    });

    // Graceful shutdown
    process.on('SIGTERM', () => {
      logger.info('SIGTERM received, shutting down...');
      server.close(() => {
        logger.info('Shutdown complete');
        process.exit(0);
      });
    });

    process.on('SIGINT', () => {
      logger.info('SIGINT received, shutting down...');
      server.close(() => {
        logger.info('Shutdown complete');
        process.exit(0);
      });
    });
  } catch (error) {
    logger.error('Failed to bootstrap auditor', error);
    process.exit(1);
  }
}

// Logger utility for Auditor
export { Logger };

bootstrap();
