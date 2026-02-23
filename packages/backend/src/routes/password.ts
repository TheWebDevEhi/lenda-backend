/**
 * Password Management API Endpoints
 * Password change, reset, and security endpoints
 */

import { Router, Request, Response } from 'express';
import { PasswordManager, PasswordResetManager } from '../../security/password';
import { Logger } from '../../utils/logger';
import { authenticateToken } from '../../middleware/auth';

const router = Router();
const logger = new Logger('Password-API');
const resetManager = new PasswordResetManager();

interface AuthRequest extends Request {
  userId?: string;
  user?: any;
}

/**
 * POST /api/password/change
 * Change current password
 */
router.post('/change', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId || req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const { currentPassword, newPassword, confirmPassword } = req.body;

    if (!currentPassword || !newPassword || !confirmPassword) {
      return res.status(400).json({ error: 'All password fields required' });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'Passwords do not match' });
    }

    // Validate new password complexity
    const validation = PasswordManager.validateComplexity(newPassword);
    if (!validation.valid) {
      return res.status(400).json({
        error: 'Password does not meet complexity requirements',
        requirements: validation.errors,
      });
    }

    // In real app, verify currentPassword against stored hash
    // For demo, assume verification passes

    // Hash new password
    const { hash } = PasswordManager.hashPassword(newPassword);

    // Store new password (in real app, save to DB)
    const tempStorage: any = global;
    if (!tempStorage.userPasswords) {
      tempStorage.userPasswords = {};
    }
    tempStorage.userPasswords[userId] = hash;

    logger.info(`Password changed for user: ${userId}`);

    res.status(200).json({
      success: true,
      data: {
        message: 'Password changed successfully',
      },
    });
  } catch (error: any) {
    logger.error(`Password change error: ${error.message}`);
    res.status(500).json({ error: 'Failed to change password' });
  }
});

/**
 * POST /api/password/reset-request
 * Request password reset
 */
router.post('/reset-request', async (req: AuthRequest, res: Response) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: 'Email required' });
    }

    // Look up user by email (in real app, query database)
    // For demo, create reset token
    const { token, expiresAt } = resetManager.createToken(email);

    // Send reset email (in real app, use email service)
    logger.info(`Password reset requested for email: ${email}`);

    // Store for demo verification
    const tempStorage: any = global;
    if (!tempStorage.resetTokens) {
      tempStorage.resetTokens = {};
    }
    tempStorage.resetTokens[email] = { token, expiresAt };

    res.status(200).json({
      success: true,
      data: {
        message: 'Password reset email sent',
        resetToken: token, // In real app, send via email only
      },
    });
  } catch (error: any) {
    logger.error(`Password reset request error: ${error.message}`);
    res.status(500).json({ error: 'Failed to process reset request' });
  }
});

/**
 * POST /api/password/reset-confirm
 * Confirm password reset with token and new password
 */
router.post('/reset-confirm', async (req: AuthRequest, res: Response) => {
  try {
    const { token, email, newPassword, confirmPassword } = req.body;

    if (!token || !email || !newPassword || !confirmPassword) {
      return res.status(400).json({ error: 'All fields required' });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'Passwords do not match' });
    }

    // Validate new password complexity
    const validation = PasswordManager.validateComplexity(newPassword);
    if (!validation.valid) {
      return res.status(400).json({
        error: 'Password does not meet complexity requirements',
        requirements: validation.errors,
      });
    }

    // Verify reset token
    const tempStorage: any = global;
    const resetData = tempStorage.resetTokens?.[email];

    if (!resetData || resetData.token !== token) {
      logger.warn(`Invalid reset token for email: ${email}`);
      return res.status(401).json({ error: 'Invalid or expired reset token' });
    }

    if (resetData.expiresAt < Date.now()) {
      delete tempStorage.resetTokens[email];
      return res.status(401).json({ error: 'Reset token expired' });
    }

    // Hash new password
    const { hash } = PasswordManager.hashPassword(newPassword);

    // Update password (in real app, save to DB)
    if (!tempStorage.userPasswords) {
      tempStorage.userPasswords = {};
    }
    tempStorage.userPasswords[email] = hash;

    // Invalidate reset token
    delete tempStorage.resetTokens[email];

    logger.info(`Password reset completed for email: ${email}`);

    res.status(200).json({
      success: true,
      data: {
        message: 'Password has been reset successfully',
      },
    });
  } catch (error: any) {
    logger.error(`Password reset confirm error: ${error.message}`);
    res.status(500).json({ error: 'Failed to reset password' });
  }
});

/**
 * POST /api/password/strength
 * Check password strength
 */
router.post('/strength', async (req: AuthRequest, res: Response) => {
  try {
    const { password } = req.body;

    if (!password) {
      return res.status(400).json({ error: 'Password required' });
    }

    const { score, feedback } = PasswordManager.getStrengthScore(password);
    const validation = PasswordManager.validateComplexity(password);

    const strengthLevels = ['Very Weak', 'Weak', 'Fair', 'Good', 'Strong', 'Very Strong'];

    res.status(200).json({
      success: true,
      data: {
        score,
        strength: strengthLevels[score],
        meetsRequirements: validation.valid,
        feedback,
        requirements: {
          minLength: PasswordManager.validateComplexity(password).errors.some((e) =>
            e.includes('length')
          ),
          uppercase: PasswordManager.validateComplexity(password).errors.some((e) =>
            e.includes('uppercase')
          ),
          lowercase: PasswordManager.validateComplexity(password).errors.some((e) =>
            e.includes('lowercase')
          ),
          numbers: PasswordManager.validateComplexity(password).errors.some((e) =>
            e.includes('number')
          ),
          symbols: PasswordManager.validateComplexity(password).errors.some((e) =>
            e.includes('symbol')
          ),
        },
      },
    });
  } catch (error: any) {
    logger.error(`Password strength check error: ${error.message}`);
    res.status(500).json({ error: 'Failed to check password strength' });
  }
});

/**
 * GET /api/password/requirements
 * Get password requirements
 */
router.get('/requirements', async (req: AuthRequest, res: Response) => {
  try {
    const requirementsText = PasswordManager.getRequirementsText();

    res.status(200).json({
      success: true,
      data: {
        requirements: requirementsText,
        minLength: 12,
        maxLength: 128,
        requireUppercase: true,
        requireLowercase: true,
        requireNumbers: true,
        requireSymbols: true,
        symbolsAllowed: '!@#$%^&*()',
      },
    });
  } catch (error: any) {
    logger.error(`Password requirements error: ${error.message}`);
    res.status(500).json({ error: 'Failed to get password requirements' });
  }
});

/**
 * POST /api/password/generate-temporary
 * Generate temporary password (admin/support only)
 */
router.post('/generate-temporary', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId || req.user?.id;

    // Verify user has admin/support role (in real app)
    if (req.user?.role !== 'admin' && req.user?.role !== 'support') {
      return res.status(403).json({ error: 'Only admins can generate temporary passwords' });
    }

    const tempPassword = PasswordManager.generateTemporaryPassword(16);

    logger.info(`Temporary password generated by: ${userId}`);

    res.status(200).json({
      success: true,
      data: {
        tempPassword,
        expiresIn: '24 hours',
        message: 'User must change password on next login',
      },
    });
  } catch (error: any) {
    logger.error(`Temporary password generation error: ${error.message}`);
    res.status(500).json({ error: 'Failed to generate temporary password' });
  }
});

/**
 * GET /api/password/history
 * Get password history (for validation on change)
 */
router.get('/history', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId || req.user?.id;

    // In real app, retrieve from database
    const tempStorage: any = global;
    const history = tempStorage.passwordHistory?.[userId] || [];

    res.status(200).json({
      success: true,
      data: {
        history: {
          count: history.length,
          preventReuseCount: 5,
          message: 'Password cannot be reused within 5 recent passwords',
        },
      },
    });
  } catch (error: any) {
    logger.error(`Password history error: ${error.message}`);
    res.status(500).json({ error: 'Failed to get password history' });
  }
});

/**
 * POST /api/password/validate
 * Validate password without changing it
 */
router.post('/validate', async (req: AuthRequest, res: Response) => {
  try {
    const { password } = req.body;

    if (!password) {
      return res.status(400).json({ error: 'Password required' });
    }

    const validation = PasswordManager.validateComplexity(password);

    res.status(200).json({
      success: true,
      data: {
        valid: validation.valid,
        errors: validation.errors,
      },
    });
  } catch (error: any) {
    logger.error(`Password validation error: ${error.message}`);
    res.status(500).json({ error: 'Failed to validate password' });
  }
});

export default router;
