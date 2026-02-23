/**
 * MFA API Routes
 * Multi-Factor Authentication endpoints
 */

import { Router, Request, Response } from 'express';
import { mfaService } from '../../services/mfa';
import { Logger } from '../../utils/logger';

const router = Router();
const logger = new Logger('MFA-API');

interface AuthRequest extends Request {
  userId?: string;
  user?: any;
}

// Middleware to extract auth
const extractAuth = (req: AuthRequest, res: Response, next: any) => {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    req.userId = authHeader.substring(7);
  }
  next();
};

const requireAuth = (req: AuthRequest, res: Response, next: any) => {
  if (!req.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  next();
};

router.use(extractAuth);

/**
 * POST /api/mfa/enroll
 * Start MFA enrollment
 */
router.post('/enroll', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId!;

    const { secret, qrCode } = await mfaService.startEnrollment(userId);

    logger.info(`MFA enrollment started: ${userId}`);

    res.json({
      success: true,
      data: {
        secret,
        qrCode,
        message: 'Scan the QR code with your authenticator app (Google Authenticator, Authy, etc)',
      },
    });
  } catch (error: any) {
    logger.error(`MFA enroll error: ${error.message}`);
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/mfa/verify-enrollment
 * Verify MFA enrollment with TOTP code
 */
router.post('/verify-enrollment', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { code } = req.body;
    const userId = req.userId!;

    if (!code) {
      return res.status(400).json({ error: 'TOTP code required' });
    }

    const { backupCodes } = await mfaService.verifyEnrollment(userId, code);

    logger.info(`MFA enrollment verified: ${userId}`);

    res.json({
      success: true,
      data: {
        enabled: true,
        message: 'MFA enabled successfully',
        backupCodes: backupCodes,
        backupCodesWarning: 'Save these backup codes in a secure location. Each can be used once if you lose access to your authenticator app.',
      },
    });
  } catch (error: any) {
    logger.error(`MFA verification error: ${error.message}`);
    res.status(400).json({ error: error.message });
  }
});

/**
 * POST /api/mfa/verify
 * Verify TOTP code (during login or for operations)
 */
router.post('/verify', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { code } = req.body;
    const userId = req.userId!;

    if (!code) {
      return res.status(400).json({ error: 'TOTP code required' });
    }

    const isValid = await mfaService.verifyCode(userId, code);

    if (!isValid) {
      return res.status(400).json({ error: 'Invalid TOTP code' });
    }

    logger.info(`MFA verification successful: ${userId}`);

    res.json({ success: true, message: 'Code verified' });
  } catch (error: any) {
    logger.error(`MFA verify error: ${error.message}`);
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/mfa/backup-code
 * Use backup code instead of TOTP
 */
router.post('/backup-code', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { code } = req.body;
    const userId = req.userId!;

    if (!code) {
      return res.status(400).json({ error: 'Backup code required' });
    }

    const used = await mfaService.useBackupCode(userId, code);

    if (!used) {
      return res.status(400).json({ error: 'Invalid or already used backup code' });
    }

    logger.info(`Backup code used: ${userId}`);

    res.json({
      success: true,
      message: 'Backup code used successfully',
      warning: 'Generate new backup codes soon',
    });
  } catch (error: any) {
    logger.error(`Backup code error: ${error.message}`);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/mfa/status
 * Get MFA status for current user
 */
router.get('/status', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId!;

    const status = await mfaService.getMFAStatus(userId);

    res.json({ success: true, data: status });
  } catch (error: any) {
    logger.error(`MFA status error: ${error.message}`);
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/mfa/regenerate-backup-codes
 * Generate new backup codes
 */
router.post('/regenerate-backup-codes', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId!;

    const backupCodes = await mfaService.regenerateBackupCodes(userId);

    logger.info(`Backup codes regenerated: ${userId}`);

    res.json({
      success: true,
      data: {
        backupCodes,
        message: 'New backup codes generated successfully',
      },
    });
  } catch (error: any) {
    logger.error(`Regenerate backup codes error: ${error.message}`);
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/mfa/disable
 * Disable MFA
 */
router.post('/disable', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { password } = req.body;
    const userId = req.userId!;

    if (!password) {
      return res.status(400).json({ error: 'Password required' });
    }

    await mfaService.disableMFA(userId, password);

    logger.info(`MFA disabled: ${userId}`);

    res.json({ success: true, message: 'MFA disabled' });
  } catch (error: any) {
    logger.error(`MFA disable error: ${error.message}`);
    res.status(400).json({ error: error.message });
  }
});

export default router;
