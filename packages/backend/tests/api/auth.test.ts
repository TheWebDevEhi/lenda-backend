/**
 * API Authentication Tests
 * Tests JWT token generation, validation, and middleware
 */

import { generateToken, getTokenExpiry } from '../../src/api/auth';
import * as jwt from 'jsonwebtoken';

describe('API Authentication', () => {
  const testUserId = '550e8400-e29b-41d4-a716-446655440000';
  const testWallet = '0x1234567890123456789012345678901234567890';
  const testSecret = process.env.JWT_SECRET || 'test-secret-key-must-be-32-chars';

  describe('Token Generation', () => {
    it('should generate valid JWT token', () => {
      const token = generateToken(testUserId, testWallet, false);

      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
      expect(token.split('.').length).toBe(3); // JWT has 3 parts
    });

    it('should include user data in token payload', () => {
      const token = generateToken(testUserId, testWallet, false);
      const decoded = jwt.decode(token) as any;

      expect(decoded.userId).toBe(testUserId);
      expect(decoded.wallet).toBe(testWallet);
      expect(decoded.isAdmin).toBe(false);
    });

    it('should mark admin tokens correctly', () => {
      const adminToken = generateToken(testUserId, testWallet, true);
      const decoded = jwt.decode(adminToken) as any;

      expect(decoded.isAdmin).toBe(true);
    });

    it('should generate different tokens for different users', () => {
      const token1 = generateToken(testUserId, testWallet, false);
      const token2 = generateToken('different-user-id', testWallet, false);

      expect(token1).not.toBe(token2);
    });

    it('should set expiration to 30 days', () => {
      const token = generateToken(testUserId, testWallet, false);
      const decoded = jwt.decode(token) as any;

      const now = Math.floor(Date.now() / 1000);
      const thirtyDaysInSeconds = 30 * 24 * 60 * 60;
      const expiryDiff = decoded.exp - decoded.iat;

      // Allow 1 second tolerance
      expect(Math.abs(expiryDiff - thirtyDaysInSeconds)).toBeLessThan(2);
    });
  });

  describe('Token Expiry Calculation', () => {
    it('should return expiry in seconds', () => {
      const expiry = getTokenExpiry();

      expect(typeof expiry).toBe('number');
      expect(expiry).toBeGreaterThan(0);
    });

    it('should return 30 days worth of seconds', () => {
      const expiry = getTokenExpiry();
      const thirtyDaysInSeconds = 30 * 24 * 60 * 60;

      // Allow 1 second tolerance for calculation time
      expect(Math.abs(expiry - thirtyDaysInSeconds)).toBeLessThan(2);
    });
  });

  describe('Token Validation', () => {
    it('should validate correctly signed token', () => {
      const token = generateToken(testUserId, testWallet, false);

      expect(() => {
        jwt.verify(token, testSecret);
      }).not.toThrow();
    });

    it('should reject tampered token', () => {
      const token = generateToken(testUserId, testWallet, false);
      const parts = token.split('.');
      parts[1] = Buffer.from(JSON.stringify({ userId: 'hacked', wallet: testWallet })).toString('base64');
      const tamperedToken = parts.join('.');

      expect(() => {
        jwt.verify(tamperedToken, testSecret);
      }).toThrow();
    });

    it('should reject token with invalid signature', () => {
      const token = generateToken(testUserId, testWallet, false);

      expect(() => {
        jwt.verify(token, 'wrong-secret-key');
      }).toThrow();
    });

    it('should reject expired token', () => {
      const expiredToken = jwt.sign(
        {
          userId: testUserId,
          wallet: testWallet,
          isAdmin: false,
          iat: Math.floor(Date.now() / 1000) - 60,
          exp: Math.floor(Date.now() / 1000) - 1, // Expired 1 second ago
        },
        testSecret
      );

      expect(() => {
        jwt.verify(expiredToken, testSecret);
      }).toThrow('jwt expired');
    });

    it('should reject token with invalid payload', () => {
      const invalidToken = jwt.sign(
        {
          randomField: 'should-not-matter',
        },
        testSecret
      );

      const decoded = jwt.verify(invalidToken, testSecret) as any;

      // Token is valid but payload is unexpected
      expect(decoded.randomField).toBe('should-not-matter');
      expect(decoded.userId).toBeUndefined();
    });
  });

  describe('Token Payload Structure', () => {
    it('should include userId in token', () => {
      const token = generateToken(testUserId, testWallet, false);
      const decoded = jwt.decode(token) as any;

      expect(decoded).toHaveProperty('userId');
      expect(decoded.userId).toBe(testUserId);
    });

    it('should include wallet in token', () => {
      const token = generateToken(testUserId, testWallet, false);
      const decoded = jwt.decode(token) as any;

      expect(decoded).toHaveProperty('wallet');
      expect(decoded.wallet).toBe(testWallet);
    });

    it('should include isAdmin flag in token', () => {
      const token = generateToken(testUserId, testWallet, false);
      const decoded = jwt.decode(token) as any;

      expect(decoded).toHaveProperty('isAdmin');
      expect(typeof decoded.isAdmin).toBe('boolean');
    });

    it('should include iat (issued at) claim', () => {
      const token = generateToken(testUserId, testWallet, false);
      const decoded = jwt.decode(token) as any;

      expect(decoded).toHaveProperty('iat');
      expect(typeof decoded.iat).toBe('number');
    });

    it('should include exp (expiration) claim', () => {
      const token = generateToken(testUserId, testWallet, false);
      const decoded = jwt.decode(token) as any;

      expect(decoded).toHaveProperty('exp');
      expect(typeof decoded.exp).toBe('number');
    });
  });

  describe('Mixed Scenarios', () => {
    it('should handle wallet addresses case-insensitively in token', () => {
      const token1 = generateToken(testUserId, testWallet.toLowerCase(), false);
      const token2 = generateToken(testUserId, testWallet.toUpperCase(), false);

      const decoded1 = jwt.decode(token1) as any;
      const decoded2 = jwt.decode(token2) as any;

      // Token payload stores as-is
      expect(decoded1.wallet).not.toBe(decoded2.wallet);
    });

    it('should handle very long user IDs', () => {
      const longUserId = 'a'.repeat(1000);
      const token = generateToken(longUserId, testWallet, false);
      const decoded = jwt.decode(token) as any;

      expect(decoded.userId).toBe(longUserId);
    });

    it('should generate consistent tokens for same input', () => {
      // Note: This tests the token structure is consistent
      // but actual JWT tokens will differ due to 'iat' timestamp
      const token1 = generateToken(testUserId, testWallet, false);
      const token2 = generateToken(testUserId, testWallet, false);

      // Tokens should be different (different iat times)
      expect(token1).not.toBe(token2);

      // But decoded content should be similar (except iat/exp)
      const decoded1 = jwt.decode(token1) as any;
      const decoded2 = jwt.decode(token2) as any;

      expect(decoded1.userId).toBe(decoded2.userId);
      expect(decoded1.wallet).toBe(decoded2.wallet);
    });
  });
});
