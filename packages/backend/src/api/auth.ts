/**
 * Authentication middleware
 * Validates JWT tokens and attaches user info to request
 */

import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { Logger } from '../utils/logger';
import { AuthUser } from './types';

const logger = new Logger('AuthMiddleware');
const JWT_SECRET = process.env.JWT_SECRET || 'your_jwt_secret_change_in_production';

// Extend Express Request type
declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      requestId?: string;
    }
  }
}

/**
 * Middleware: Verify JWT token
 * Attaches user info to request if valid
 */
export function verifyToken(req: Request, res: Response, next: NextFunction): void {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      res.status(401).json({
        error: 'Missing authorization header',
        code: 'MISSING_AUTH_HEADER',
        statusCode: 401,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      res.status(401).json({
        error: 'Invalid authorization header format',
        code: 'INVALID_AUTH_FORMAT',
        statusCode: 401,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const decoded = jwt.verify(token, JWT_SECRET) as AuthUser & { iat: number; exp: number };
    req.user = {
      userId: decoded.userId,
      wallet: decoded.wallet,
    };

    next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      res.status(401).json({
        error: 'Token expired',
        code: 'TOKEN_EXPIRED',
        statusCode: 401,
        timestamp: new Date().toISOString(),
      });
    } else if (error instanceof jwt.JsonWebTokenError) {
      res.status(403).json({
        error: 'Invalid token',
        code: 'INVALID_TOKEN',
        statusCode: 403,
        timestamp: new Date().toISOString(),
      });
    } else {
      logger.error('Token verification error', error);
      res.status(500).json({
        error: 'Internal server error',
        code: 'INTERNAL_ERROR',
        statusCode: 500,
        timestamp: new Date().toISOString(),
      });
    }
  }
}

/**
 * Middleware: Optional token verification
 * Attaches user if valid token, otherwise continues
 */
export function verifyTokenOptional(req: Request, res: Response, next: NextFunction): void {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader) {
      const token = authHeader.split(' ')[1];
      if (token) {
        const decoded = jwt.verify(token, JWT_SECRET) as AuthUser & { iat: number; exp: number };
        req.user = {
          userId: decoded.userId,
          wallet: decoded.wallet,
        };
      }
    }
    next();
  } catch (error) {
    // Ignore verification errors and continue without user
    next();
  }
}

/**
 * Middleware: Verify admin token
 * Checks for special admin JWT claim
 */
export function verifyAdminToken(req: Request, res: Response, next: NextFunction): void {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      res.status(401).json({
        error: 'Missing authorization header',
        code: 'MISSING_AUTH_HEADER',
        statusCode: 401,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      res.status(401).json({
        error: 'Invalid authorization header format',
        code: 'INVALID_AUTH_FORMAT',
        statusCode: 401,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const decoded = jwt.verify(token, JWT_SECRET) as any;
    
    if (!decoded.isAdmin) {
      res.status(403).json({
        error: 'Admin access required',
        code: 'ADMIN_ACCESS_REQUIRED',
        statusCode: 403,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    req.user = {
      userId: decoded.userId,
      wallet: decoded.wallet,
    };

    next();
  } catch (error) {
    logger.error('Admin token verification error', error);
    res.status(403).json({
      error: 'Invalid admin token',
      code: 'INVALID_ADMIN_TOKEN',
      statusCode: 403,
      timestamp: new Date().toISOString(),
    });
  }
}

/**
 * Generate JWT token
 */
export function generateToken(userId: string, wallet: string, isAdmin: boolean = false): string {
  return jwt.sign(
    {
      userId,
      wallet,
      isAdmin,
      iat: Math.floor(Date.now() / 1000),
    },
    JWT_SECRET,
    {
      expiresIn: '30d', // 30 day expiry
    }
  );
}

/**
 * Get token expiry time
 */
export function getTokenExpiry(): number {
  // 30 days in seconds
  return 30 * 24 * 60 * 60;
}
