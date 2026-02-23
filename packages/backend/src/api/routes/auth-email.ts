/**
 * Authentication API Routes
 * Signup, login, password management, and session management endpoints
 */

import { Router, Request, Response } from 'express';
import { authService } from '../../services/auth';
import { Logger } from '../../utils/logger';

const router = Router();
const logger = new Logger('Auth-API');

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

router.use(extractAuth);

/**
 * POST /api/auth/signup
 * Register new user with email and password
 */
router.post('/signup', async (req: AuthRequest, res: Response) => {
  try {
    const { email, password, passwordConfirm, bitcoinAddress } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    const result = await authService.signup({
      email,
      password,
      passwordConfirm,
      bitcoinAddress,
    });

    logger.info(`Signup successful: ${email}`);

    res.status(201).json({
      success: true,
      data: {
        userId: result.userId,
        email,
        message: 'Signup successful',
      },
    });
  } catch (error: any) {
    logger.error(`Signup error: ${error.message}`);
    res.status(400).json({ error: error.message });
  }
});

/**
 * POST /api/auth/login
 * Authenticate user with email and password
 */
router.post('/login', async (req: AuthRequest, res: Response) => {
  try {
    const { email, password, mfaCode } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    const result = await authService.login({
      email,
      password,
      mfaCode,
    });

    if (result.requiresMFA) {
      return res.status(200).json({
        success: true,
        data: {
          userId: result.userId,
          email: result.email,
          requiresMFA: true,
          message: 'Enter your MFA code to continue',
        },
      });
    }

    logger.info(`Login successful: ${email}`);

    res.status(200).json({
      success: true,
      data: {
        userId: result.userId,
        email: result.email,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        mfaEnabled: false,
        message: 'Login successful',
      },
    });
  } catch (error: any) {
    logger.error(`Login error: ${error.message}`);
    res.status(401).json({ error: error.message });
  }
});

/**
 * POST /api/auth/logout
 * Logout user
 */
router.post('/logout', async (req: AuthRequest, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const token = req.headers.authorization?.split(' ')[1];

    await authService.logout(req.userId, token || '');

    logger.info(`Logout: ${req.userId}`);

    res.json({ success: true, message: 'Logged out' });
  } catch (error: any) {
    logger.error(`Logout error: ${error.message}`);
    res.status(500).json({ error: 'Logout failed' });
  }
});

/**
 * GET /api/auth/profile
 * Get current user profile
 */
router.get('/profile', async (req: AuthRequest, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const user = await authService.getUserProfile(req.userId);

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ success: true, data: user });
  } catch (error: any) {
    logger.error(`Get profile error: ${error.message}`);
    res.status(500).json({ error: 'Failed to get profile' });
  }
});

/**
 * POST /api/auth/password/change
 * Change user password
 */
router.post('/password/change', async (req: AuthRequest, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const { currentPassword, newPassword, newPasswordConfirm } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'All password fields required' });
    }

    if (newPassword !== newPasswordConfirm) {
      return res.status(400).json({ error: 'Passwords do not match' });
    }

    await authService.changePassword(req.userId, currentPassword, newPassword);

    logger.info(`Password changed: ${req.userId}`);

    res.json({ success: true, message: 'Password changed successfully' });
  } catch (error: any) {
    logger.error(`Password change error: ${error.message}`);
    res.status(400).json({ error: error.message });
  }
});

/**
 * POST /api/auth/password/reset-request
 * Request password reset
 */
router.post('/password/reset-request', async (req: AuthRequest, res: Response) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: 'Email required' });
    }

    const result = await authService.requestPasswordReset(email);

    logger.info(`Password reset requested: ${email}`);

    // In production, send email with reset link
    // For demo, return the token
    res.json({
      success: true,
      data: {
        message: 'Check your email for password reset instructions',
        resetToken: process.env.NODE_ENV === 'development' ? result.resetToken : undefined,
      },
    });
  } catch (error: any) {
    logger.error(`Password reset request error: ${error.message}`);
    res.status(500).json({ error: 'Failed to request password reset' });
  }
});

/**
 * POST /api/auth/password/reset
 * Reset password with token
 */
router.post('/password/reset', async (req: AuthRequest, res: Response) => {
  try {
    const { email, token, newPassword, newPasswordConfirm } = req.body;

    if (!email || !token || !newPassword) {
      return res.status(400).json({ error: 'Email, token, and password required' });
    }

    if (newPassword !== newPasswordConfirm) {
      return res.status(400).json({ error: 'Passwords do not match' });
    }

    await authService.resetPassword(email, token, newPassword);

    logger.info(`Password reset: ${email}`);

    res.json({ success: true, message: 'Password reset successful' });
  } catch (error: any) {
    logger.error(`Password reset error: ${error.message}`);
    res.status(400).json({ error: error.message });
  }
});

/**
 * POST /api/auth/verify-token
 * Verify access token validity
 */
router.post('/verify-token', async (req: AuthRequest, res: Response) => {
  try {
    const { token } = req.body;

    if (!req.userId || !token) {
      return res.status(401).json({ error: 'Token verification failed' });
    }

    const isValid = await authService.verifySessionToken(req.userId, token);

    if (!isValid) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }

    res.json({ success: true, valid: true });
  } catch (error: any) {
    logger.error(`Token verification error: ${error.message}`);
    res.status(500).json({ error: 'Token verification failed' });
  }
});

export default router;
