/**
 * Password Management Module
 * Password hashing, validation, and complexity requirements
 */

import crypto from 'crypto';
import { Logger } from '../utils/logger';

const logger = new Logger('PasswordManager');

/**
 * Password Complexity Requirements
 */
export const PasswordRequirements = {
  minLength: 12,
  maxLength: 128,
  requireUppercase: true,
  requireLowercase: true,
  requireNumbers: true,
  requireSymbols: true,
  symbols: '!@#$%^&*()_+-=[]{}|;:,.<>?',
};

/**
 * Common passwords blacklist (sample)
 */
const CommonPasswords = new Set([
  'password',
  'password123',
  '123456789',
  'qwerty',
  'qwerty123',
  'abc123',
  'letmein',
  'welcome',
  'monkey',
  'dragon',
  '1234567890',
  'admin',
  'administrator',
  'root',
  'toor',
  'guest',
  'bitcoin',
  'ethereum',
  'crypto',
  'blockchain',
]);

/**
 * Bcrypt implementation (using crypto for demo - use bcryptjs in production)
 */
export class PasswordManager {
  /**
   * Validate password complexity
   */
  static validateComplexity(password: string): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!password) {
      errors.push('Password is required');
      return { valid: false, errors };
    }

    if (password.length < PasswordRequirements.minLength) {
      errors.push(`Password must be at least ${PasswordRequirements.minLength} characters`);
    }

    if (password.length > PasswordRequirements.maxLength) {
      errors.push(`Password must not exceed ${PasswordRequirements.maxLength} characters`);
    }

    if (PasswordRequirements.requireUppercase && !/[A-Z]/.test(password)) {
      errors.push('Password must contain at least one uppercase letter');
    }

    if (PasswordRequirements.requireLowercase && !/[a-z]/.test(password)) {
      errors.push('Password must contain at least one lowercase letter');
    }

    if (PasswordRequirements.requireNumbers && !/[0-9]/.test(password)) {
      errors.push('Password must contain at least one number');
    }

    if (PasswordRequirements.requireSymbols) {
      const symbolRegex = new RegExp(`[${PasswordRequirements.symbols.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')}]`);
      if (!symbolRegex.test(password)) {
        errors.push(`Password must contain at least one symbol (${PasswordRequirements.symbols})`);
      }
    }

    if (CommonPasswords.has(password.toLowerCase())) {
      errors.push('This password is too common. Please choose a more unique password.');
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Hash password using PBKDF2 (simplified - use bcryptjs in production)
   */
  static hashPassword(password: string, salt?: Buffer): { hash: string; salt: string } {
    const saltBuffer = salt || crypto.randomBytes(32);

    // PBKDF2: 100,000 iterations, SHA-256
    const hash = crypto.pbkdf2Sync(password, saltBuffer, 100000, 64, 'sha256');

    return {
      hash: `${saltBuffer.toString('hex')}:${hash.toString('hex')}`,
      salt: saltBuffer.toString('hex'),
    };
  }

  /**
   * Verify password against hash
   */
  static verifyPassword(password: string, hash: string): boolean {
    try {
      const [saltHex, hashHex] = hash.split(':');
      const salt = Buffer.from(saltHex, 'hex');

      const computed = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha256');
      const stored = Buffer.from(hashHex, 'hex');

      // Constant-time comparison
      return crypto.timingSafeEqual(computed, stored);
    } catch (error) {
      logger.error('Error verifying password', error);
      return false;
    }
  }

  /**
   * Check if password is in history
   */
  static isInHistory(password: string, passwordHistory: string[]): boolean {
    for (const oldHash of passwordHistory) {
      if (this.verifyPassword(password, oldHash)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Generate password reset token
   */
  static generateResetToken(): { token: string; hash: string; expiresAt: Date } {
    const token = crypto.randomBytes(32).toString('hex');
    const hash = crypto.createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    return { token, hash, expiresAt };
  }

  /**
   * Verify reset token
   */
  static verifyResetToken(token: string, storedHash: string, expiresAt: Date): boolean {
    if (new Date() > expiresAt) {
      return false;
    }

    const hash = crypto.createHash('sha256').update(token).digest('hex');
    return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(storedHash));
  }

  /**
   * Get password strength score (0-5)
   */
  static getStrengthScore(password: string): { score: number; feedback: string[] } {
    let score = 0;
    const feedback: string[] = [];

    // Length (0-2 points)
    if (password.length >= PasswordRequirements.minLength) {
      score += 1;
    }
    if (password.length >= 16) {
      score += 1;
    }

    // Character variety (0-2 points)
    const varieties = {
      lowercase: /[a-z]/.test(password),
      uppercase: /[A-Z]/.test(password),
      numbers: /[0-9]/.test(password),
      symbols: new RegExp(`[${PasswordRequirements.symbols.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')}]`).test(password),
    };

    const varietyCount = Object.values(varieties).filter(Boolean).length;
    if (varietyCount >= 3) {
      score += 1;
    }
    if (varietyCount >= 4) {
      score += 1;
    }

    // Pattern detection (0-1 point)
    if (!/(.)(\1{2,})/.test(password) && !/(012|123|234|345|456|567|678|789|890|abc|bcd|cde)/.test(password)) {
      score += 1;
    } else {
      feedback.push('Avoid repeating characters or sequential patterns');
    }

    // Warnings
    if (password.length < 16) {
      feedback.push('Use at least 16 characters for maximum security');
    }

    if (CommonPasswords.has(password.toLowerCase())) {
      score = 0;
      feedback.push('This password is too common');
    }

    return { score: Math.min(score, 5), feedback };
  }

  /**
   * Generate temporary password
   */
  static generateTemporaryPassword(length: number = 16): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+-=[]{}|;:,.<>?';
    let password = '';

    for (let i = 0; i < length; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }

    return password;
  }

  /**
   * Compare password hashes safely
   */
  static compareHashes(hash1: string, hash2: string): boolean {
    try {
      return crypto.timingSafeEqual(Buffer.from(hash1), Buffer.from(hash2));
    } catch (error) {
      return false;
    }
  }

  /**
   * Password requirements as string
   */
  static getRequirementsText(): string {
    return `Password must:
- Be at least ${PasswordRequirements.minLength} characters long
- Contain at least one uppercase letter
- Contain at least one lowercase letter
- Contain at least one number
- Contain at least one symbol (${PasswordRequirements.symbols})
- Not be a common password`;
  }
}

/**
 * Password Reset Token Manager
 */
export class PasswordResetManager {
  private tokens: Map<string, { hash: string; userId: string; expiresAt: Date; used: boolean }> = new Map();

  /**
   * Create reset token
   */
  createToken(userId: string): { token: string; expiresAt: Date } {
    const { token, hash, expiresAt } = PasswordManager.generateResetToken();

    this.tokens.set(hash, {
      hash,
      userId,
      expiresAt,
      used: false,
    });

    logger.info(`Password reset token created for user ${userId}`);

    return { token, expiresAt };
  }

  /**
   * Verify and use token
   */
  verifyAndUseToken(token: string, userId: string): { valid: boolean; userId: string | null } {
    const hash = crypto.createHash('sha256').update(token).digest('hex');
    const entry = this.tokens.get(hash);

    if (!entry) {
      return { valid: false, userId: null };
    }

    if (new Date() > entry.expiresAt) {
      this.tokens.delete(hash);
      return { valid: false, userId: null };
    }

    if (entry.used) {
      return { valid: false, userId: null };
    }

    if (entry.userId !== userId) {
      return { valid: false, userId: null };
    }

    // Mark as used
    entry.used = true;

    logger.info(`Password reset token verified for user ${userId}`);

    return { valid: true, userId: entry.userId };
  }

  /**
   * Invalidate token
   */
  invalidateToken(token: string): void {
    const hash = crypto.createHash('sha256').update(token).digest('hex');
    this.tokens.delete(hash);
  }

  /**
   * Cleanup expired tokens
   */
  cleanupExpiredTokens(): void {
    const now = new Date();
    let count = 0;

    this.tokens.forEach((entry, hash) => {
      if (now > entry.expiresAt) {
        this.tokens.delete(hash);
        count++;
      }
    });

    if (count > 0) {
      logger.info(`Cleaned up ${count} expired password reset tokens`);
    }
  }
}

export const passwordResetManager = new PasswordResetManager();

// Periodic cleanup
setInterval(() => passwordResetManager.cleanupExpiredTokens(), 60 * 60 * 1000); // Every hour
