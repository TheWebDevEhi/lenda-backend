/**
 * MFA API Endpoints
 * Multi-Factor Authentication endpoints
 */

import { Router, Request, Response } from 'express';
import { MFAManager } from '../../security/mfa';
import { Logger } from '../../utils/logger';
import { authenticateToken } from '../../middleware/auth';

const router = Router();
const logger = new Logger('MFA-API');

interface AuthRequest extends Request {
  userId?: string;
  user?: any;
}

/**
 * POST /api/mfa/enroll
 * Start MFA enrollment process
 */
router.post('/enroll', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId || req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const mfaManager = new MFAManager();
    const { secret, qrCode } = mfaManager.generateSecret();

    // Store secret temporarily (in real app, save to DB in pending state)
    const tempStorage: any = global;
    if (!tempStorage.pendingMFA) {
      tempStorage.pendingMFA = {};
    }
    tempStorage.pendingMFA[userId] = {
      secret,
      createdAt: Date.now(),
      expiresAt: Date.now() + 10 * 60 * 1000, // 10 minutes
    };

    logger.info(`MFA enrollment started for user: ${userId}`);

    res.status(200).json({
      success: true,
      data: {
        secret,
        qrCode,
        message: 'Scan the QR code with your authenticator app',
      },
    });
  } catch (error: any) {
    logger.error(`MFA enrollment error: ${error.message}`);
    res.status(500).json({ error: 'Failed to start MFA enrollment' });
  }
});

/**
 * POST /api/mfa/verify-enrollment
 * Verify MFA enrollment with code
 */
router.post('/verify-enrollment', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId || req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const { code } = req.body;
    if (!code) {
      return res.status(400).json({ error: 'TOTP code required' });
    }

    const tempStorage: any = global;
    const pending = tempStorage.pendingMFA?.[userId];

    if (!pending) {
      return res.status(400).json({ error: 'No pending MFA enrollment' });
    }

    if (pending.expiresAt < Date.now()) {
      delete tempStorage.pendingMFA[userId];
      return res.status(400).json({ error: 'Enrollment expired' });
    }

    const mfaManager = new MFAManager();
    const isValid = mfaManager.verifyTOTPCode(pending.secret, code);

    if (!isValid) {
      return res.status(400).json({ error: 'Invalid code' });
    }

    // Generate backup codes
    const backupCodes = mfaManager.generateBackupCodes();

    // Store backup codes hash (in real app, store in DB)
    if (!tempStorage.userMFA) {
      tempStorage.userMFA = {};
    }
    tempStorage.userMFA[userId] = {
      secret: pending.secret,
      backupCodes,
      enabledAt: Date.now(),
    };

    delete tempStorage.pendingMFA[userId];

    logger.info(`MFA enrollment verified for user: ${userId}`);

    res.status(200).json({
      success: true,
      data: {
        message: 'MFA enabled successfully',
        backupCodes,
        warning: 'Save these backup codes in a safe place',
      },
    });
  } catch (error: any) {
    logger.error(`MFA verification error: ${error.message}`);
    res.status(500).json({ error: 'Failed to verify MFA' });
  }
});

/**
 * POST /api/mfa/verify
 * Verify TOTP code during login
 */
router.post('/verify', async (req: AuthRequest, res: Response) => {
  try {
    const { userId, code } = req.body;

    if (!userId || !code) {
      return res.status(400).json({ error: 'userId and code required' });
    }

    const tempStorage: any = global;
    const userMFA = tempStorage.userMFA?.[userId];

    if (!userMFA) {
      return res.status(400).json({ error: 'User does not have MFA enabled' });
    }

    const mfaManager = new MFAManager();
    const isValid = mfaManager.verifyTOTPCode(userMFA.secret, code);

    if (!isValid) {
      return res.status(401).json({ error: 'Invalid MFA code' });
    }

    logger.info(`MFA verification successful for user: ${userId}`);

    res.status(200).json({
      success: true,
      data: {
        message: 'MFA verification successful',
        verified: true,
      },
    });
  } catch (error: any) {
    logger.error(`MFA verify error: ${error.message}`);
    res.status(500).json({ error: 'MFA verification failed' });
  }
});

/**
 * POST /api/mfa/verify-backup
 * Verify backup code
 */
router.post('/verify-backup', async (req: AuthRequest, res: Response) => {
  try {
    const { userId, code } = req.body;

    if (!userId || !code) {
      return res.status(400).json({ error: 'userId and code required' });
    }

    const tempStorage: any = global;
    const userMFA = tempStorage.userMFA?.[userId];

    if (!userMFA) {
      return res.status(400).json({ error: 'User does not have MFA enabled' });
    }

    const mfaManager = new MFAManager();
    const isValid = mfaManager.verifyBackupCode(code, userMFA.backupCodes);

    if (!isValid) {
      return res.status(401).json({ error: 'Invalid backup code' });
    }

    // Remove used code
    userMFA.backupCodes = userMFA.backupCodes.filter((c: any) => c.code !== code);

    logger.info(`Backup code verified for user: ${userId}, ${userMFA.backupCodes.length} remaining`);

    res.status(200).json({
      success: true,
      data: {
        message: 'Backup code verified',
        verified: true,
        remainingCodes: userMFA.backupCodes.length,
      },
    });
  } catch (error: any) {
    logger.error(`Backup code verification error: ${error.message}`);
    res.status(500).json({ error: 'Backup code verification failed' });
  }
});

/**
 * GET /api/mfa/status
 * Get MFA status for current user
 */
router.get('/status', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId || req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const tempStorage: any = global;
    const userMFA = tempStorage.userMFA?.[userId];

    res.status(200).json({
      success: true,
      data: {
        mfaEnabled: !!userMFA,
        enabledAt: userMFA?.enabledAt || null,
        backupCodesRemaining: userMFA?.backupCodes?.length || 0,
      },
    });
  } catch (error: any) {
    logger.error(`MFA status error: ${error.message}`);
    res.status(500).json({ error: 'Failed to get MFA status' });
  }
});

/**
 * POST /api/mfa/disable
 * Disable MFA for user
 */
router.post('/disable', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId || req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const { password } = req.body;
    if (!password) {
      return res.status(400).json({ error: 'Password required to disable MFA' });
    }

    // Verify password (in real app, check against stored hash)
    const tempStorage: any = global;
    delete tempStorage.userMFA?.[userId];

    logger.info(`MFA disabled for user: ${userId}`);

    res.status(200).json({
      success: true,
      data: {
        message: 'MFA has been disabled',
      },
    });
  } catch (error: any) {
    logger.error(`MFA disable error: ${error.message}`);
    res.status(500).json({ error: 'Failed to disable MFA' });
  }
});

/**
 * POST /api/mfa/regenerate-backup
 * Regenerate backup codes
 */
router.post('/regenerate-backup', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId || req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const tempStorage: any = global;
    const userMFA = tempStorage.userMFA?.[userId];

    if (!userMFA) {
      return res.status(400).json({ error: 'User does not have MFA enabled' });
    }

    const mfaManager = new MFAManager();
    const newBackupCodes = mfaManager.generateBackupCodes();

    userMFA.backupCodes = newBackupCodes;

    logger.info(`Backup codes regenerated for user: ${userId}`);

    res.status(200).json({
      success: true,
      data: {
        backupCodes: newBackupCodes,
        message: 'Backup codes regenerated successfully',
      },
    });
  } catch (error: any) {
    logger.error(`Backup code regeneration error: ${error.message}`);
    res.status(500).json({ error: 'Failed to regenerate backup codes' });
  }
});

export default router;
