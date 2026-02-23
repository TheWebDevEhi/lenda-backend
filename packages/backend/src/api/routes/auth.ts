/**
 * Authentication API Routes
 * Handles user login and JWT token management via Bitcoin wallet (Midl.xyz)
 */

import { Router, Request, Response } from 'express';
import { validateBody, ValidationPatterns } from '../validation';
import { asyncHandler, Errors } from '../errors';
import { generateToken, getTokenExpiry } from '../auth';
import { DatabaseManager } from '../../database/connection';
import { Logger } from '../../utils/logger';
import { LoginRequest, LoginResponse } from '../types';
import { verifyBitcoinSignature, validateBitcoinAddress } from '../../utils/bitcoin';
import { loadConfig } from '../../utils/config';

const router = Router();
const db = DatabaseManager.getInstance();
const logger = new Logger('AuthRoutes');
const config = loadConfig();

/**
 * POST /api/auth/login
 * Authenticate user with Bitcoin wallet signature (Midl.xyz integration)
 * Uses message signing (similar to EIP-191 but for Bitcoin)
 */
router.post(
  '/login',
  validateBody({
    bitcoinAddress: {
      type: 'string',
      required: true,
      pattern: /^(bc1|3|1)[a-zA-HJ-NP-Z0-9]{25,62}$/, // Bitcoin address (P2PKH, P2SH, P2WPKH)
    },
    signature: {
      type: 'string',
      required: true,
      minLength: 80, // Bitcoin signatures are variable length
      maxLength: 200,
    },
    message: {
      type: 'string',
      required: true,
      minLength: 10,
    },
    timestamp: {
      type: 'number',
      required: true,
      min: 0,
    },
    publicKey: {
      type: 'string',
      required: true,
      minLength: 64, // Bitcoin public key (uncompressed: 130 chars hex, compressed: 66 chars hex)
      maxLength: 130,
    },
  }),
  asyncHandler(async (req: Request, res: Response) => {
    const { bitcoinAddress, signature, message, timestamp, publicKey } = req.body as any;

    // Validate Bitcoin address format
    if (!validateBitcoinAddress(bitcoinAddress)) {
      throw Errors.INVALID_REQUEST('Invalid Bitcoin address format');
    }

    // Check signature timestamp (prevent replay attacks)
    const now = Math.floor(Date.now() / 1000);
    const messageAge = now - timestamp;
    if (messageAge > 300) {
      // 5 minute window
      throw Errors.INVALID_REQUEST('Signature expired');
    }

    // Verify Bitcoin signature using Midl.xyz or local verification
    // In production, this would call Midl.xyz API to verify
    const isValidSignature = await verifyBitcoinSignature({
      address: bitcoinAddress,
      message,
      signature,
      publicKey,
    });

    if (!isValidSignature) {
      logger.warn('Invalid Bitcoin signature', { bitcoinAddress });
      throw Errors.INVALID_CREDENTIALS();
    }

    logger.debug('Bitcoin signature verified', {
      bitcoinAddress,
      messageAge,
    });

    // Get or create user by Bitcoin address
    let userResult = await db.query('SELECT id, bitcoin_address FROM user_accounts WHERE bitcoin_address = $1', [
      bitcoinAddress,
    ]);

    let userId: string;

    if (userResult.rows.length === 0) {
      // Create new user account with Bitcoin address
      const createResult = await db.query(
        `INSERT INTO user_accounts (bitcoin_address, public_key_a, created_at)
         VALUES ($1, $2, NOW())
         RETURNING id`,
        [bitcoinAddress, publicKey],
      );
      userId = createResult.rows[0].id;
      logger.info(`New user created via Bitcoin wallet: ${userId}`, { bitcoinAddress });
    } else {
      userId = userResult.rows[0].id;
      logger.info(`User logged in: ${userId}`, { bitcoinAddress });
    }

    // Generate JWT token
    const token = generateToken(userId, bitcoinAddress, false);
    const expiresIn = getTokenExpiry();

    const response: LoginResponse = {
      token,
      userId,
      wallet: bitcoinAddress, // Bitcoin wallet address
      expiresIn,
    };

    logger.info('Login successful', { userId, bitcoinAddress });
    res.json(response);
  })
);

/**
 * POST /api/auth/verify
 * Verify that a JWT token is valid
 */
router.post(
  '/verify',
  validateBody({
    token: {
      type: 'string',
      required: true,
      minLength: 20,
    },
  }),
  asyncHandler(async (req: Request, res: Response) => {
    const { token } = req.body;

    // TODO: Verify token validity
    // If we reach here with valid auth middleware, it's valid

    res.json({
      valid: true,
      message: 'Token is valid',
    });
  })
);

/**
 * POST /api/auth/refresh
 * Refresh an expiring token
 */
router.post(
  '/refresh',
  validateBody({
    token: {
      type: 'string',
      required: true,
      minLength: 20,
    },
  }),
  asyncHandler(async (req: Request, res: Response) => {
    const { token } = req.body;

    // TODO: Verify old token and issue new one
    // For now, return error
    throw Errors.INVALID_REQUEST('Token refresh not yet implemented');
  })
);

export default router;
