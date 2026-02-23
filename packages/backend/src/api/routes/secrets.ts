/**
 * API Routes for Secrets Management
 */

import { Router, Request, Response } from 'express';
import { SecretsManager } from '../../security/secrets';
import { validateRequest } from '../../api/validation';
import { errorHandler } from '../../api/errors';

const router = Router();
const secretsManager = new SecretsManager();

/**
 * POST /api/secrets
 * Create and store a new secret
 */
router.post('/', validateRequest('POST', '/api/secrets'), async (req: Request, res: Response) => {
  try {
    const { name, value, expiresIn } = req.body;

    if (!name || !value) {
      return res.status(400).json({
        success: false,
        error: 'name and value are required',
      });
    }

    const secret = await secretsManager.storeSecret(name, value, expiresIn);

    res.json({
      success: true,
      data: {
        id: secret.id,
        name: secret.name,
        version: secret.version,
        createdAt: secret.createdAt,
      },
    });
  } catch (error) {
    errorHandler(error, req, res);
  }
});

/**
 * GET /api/secrets/:id
 * Get secret metadata (without exposing the value)
 */
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const metadata = await secretsManager.getSecretMetadata(id);

    res.json({
      success: true,
      data: metadata,
    });
  } catch (error) {
    errorHandler(error, req, res);
  }
});

/**
 * POST /api/secrets/:id/rotate
 * Rotate a secret to a new version
 */
router.post('/:id/rotate', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { newValue } = req.body;

    if (!newValue) {
      return res.status(400).json({
        success: false,
        error: 'newValue is required',
      });
    }

    const rotated = await secretsManager.rotateSecret(id, newValue);

    res.json({
      success: true,
      data: {
        id: rotated.id,
        name: rotated.name,
        version: rotated.version,
        rotatedAt: rotated.rotatedAt,
      },
    });
  } catch (error) {
    errorHandler(error, req, res);
  }
});

/**
 * POST /api/secrets/:id/revoke
 * Revoke a secret
 */
router.post('/:id/revoke', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    await secretsManager.revokeSecret(id);

    res.json({
      success: true,
      message: 'Secret revoked successfully',
    });
  } catch (error) {
    errorHandler(error, req, res);
  }
});

/**
 * GET /api/secrets/:id/audit-log
 * Get audit log for a secret
 */
router.get('/:id/audit-log', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const auditLog = await secretsManager.getAuditLog(id);

    res.json({
      success: true,
      data: auditLog,
    });
  } catch (error) {
    errorHandler(error, req, res);
  }
});

export default router;
