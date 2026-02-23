/**
 * Multi-Factor Authentication (MFA) Module
 * TOTP-based MFA with backup codes
 */

import crypto from 'crypto';
import { Logger } from '../utils/logger';

const logger = new Logger('MFA');

/**
 * TOTP Configuration
 */
export const TOTPConfig = {
  window: 1, // Allow ±1 time window (±30 seconds)
  timeWindow: 30 * 1000, // 30 seconds
  digits: 6, // 6-digit codes
  issuer: 'Lenda',
  appName: 'Lenda Finance',
};

/**
 * Generate random secret for TOTP
 */
export function generateSecret(): string {
  // Generate 32 bytes and encode as base32 (compatible with authenticator apps)
  return crypto.randomBytes(32).toString('hex').substring(0, 32);
}

/**
 * Encrypt secret for storage
 */
export function encryptSecret(secret: string, masterKey: string): string {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(
    'aes-256-cbc',
    Buffer.from(masterKey.padEnd(32, '0').substring(0, 32)),
    iv
  );

  let encrypted = cipher.update(secret, 'utf8', 'hex');
  encrypted += cipher.final('hex');

  return `${iv.toString('hex')}:${encrypted}`;
}

/**
 * Decrypt secret from storage
 */
export function decryptSecret(encryptedSecret: string, masterKey: string): string {
  const [ivHex, encrypted] = encryptedSecret.split(':');
  const iv = Buffer.from(ivHex, 'hex');

  const decipher = crypto.createDecipheriv(
    'aes-256-cbc',
    Buffer.from(masterKey.padEnd(32, '0').substring(0, 32)),
    iv
  );

  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');

  return decrypted;
}

/**
 * Generate TOTP code from secret
 */
export function generateTOTPCode(secret: string): { code: string; expiresIn: number } {
  // Simple TOTP implementation
  const time = Math.floor(Date.now() / TOTPConfig.timeWindow);
  const message = Buffer.alloc(8);
  for (let i = 0; i < 8; i++) {
    message[7 - i] = time & 0xff;
    time >>= 8;
  }

  // HMAC-SHA1
  const hmac = crypto.createHmac('sha1', Buffer.from(secret, 'hex'));
  hmac.update(message);
  const digest = hmac.digest();

  const offset = digest[digest.length - 1] & 0x0f;
  const otp =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);

  const code = (otp % Math.pow(10, TOTPConfig.digits)).toString().padStart(TOTPConfig.digits, '0');
  const expiresIn = TOTPConfig.timeWindow - (Date.now() % TOTPConfig.timeWindow);

  return { code, expiresIn };
}

/**
 * Verify TOTP code
 */
export function verifyTOTPCode(secret: string, code: string): boolean {
  const now = Math.floor(Date.now() / TOTPConfig.timeWindow);

  // Check current window and adjacent windows
  for (let i = -TOTPConfig.window; i <= TOTPConfig.window; i++) {
    const time = now + i;
    const message = Buffer.alloc(8);
    let t = time;
    for (let j = 0; j < 8; j++) {
      message[7 - j] = t & 0xff;
      t >>= 8;
    }

    const hmac = crypto.createHmac('sha1', Buffer.from(secret, 'hex'));
    hmac.update(message);
    const digest = hmac.digest();

    const offset = digest[digest.length - 1] & 0x0f;
    const otp =
      ((digest[offset] & 0x7f) << 24) |
      ((digest[offset + 1] & 0xff) << 16) |
      ((digest[offset + 2] & 0xff) << 8) |
      (digest[offset + 3] & 0xff);

    const expectedCode = (otp % Math.pow(10, TOTPConfig.digits))
      .toString()
      .padStart(TOTPConfig.digits, '0');

    if (expectedCode === code) {
      return true;
    }
  }

  return false;
}

/**
 * Generate backup codes
 */
export function generateBackupCodes(count: number = 8): string[] {
  const codes: string[] = [];

  for (let i = 0; i < count; i++) {
    // Generate 8-character backup code
    const code = crypto
      .randomBytes(4)
      .toString('hex')
      .substring(0, 8)
      .toUpperCase();
    codes.push(code);
  }

  return codes;
}

/**
 * Hash backup code for storage
 */
export function hashBackupCode(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex');
}

/**
 * Verify backup code
 */
export function verifyBackupCode(code: string, hashedCode: string): boolean {
  const hash = crypto.createHash('sha256').update(code).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(hashedCode));
}

/**
 * MFA Manager
 */
export class MFAManager {
  private masterKey: string;

  constructor(masterKey: string = process.env.MFA_MASTER_KEY || 'default-master-key') {
    this.masterKey = masterKey;
  }

  /**
   * Start MFA enrollment
   */
  startEnrollment(userId: string): {
    secret: string;
    secretEncrypted: string;
    qrCode: string;
    manualEntryKey: string;
  } {
    const secret = generateSecret();
    const secretEncrypted = encryptSecret(secret, this.masterKey);

    // Generate QR code URL (simplified - in real app use qrcode library)
    const qrCode = `otpauth://totp/${TOTPConfig.appName}:${userId}?secret=${secret}&issuer=${TOTPConfig.issuer}`;

    logger.info(`MFA enrollment started for user ${userId}`);

    return {
      secret,
      secretEncrypted,
      qrCode,
      manualEntryKey: secret,
    };
  }

  /**
   * Verify enrollment TOTP
   */
  verifyEnrollment(secretEncrypted: string, code: string): boolean {
    try {
      const secret = decryptSecret(secretEncrypted, this.masterKey);
      return verifyTOTPCode(secret, code);
    } catch (error) {
      logger.error('Error verifying enrollment', error);
      return false;
    }
  }

  /**
   * Generate backup codes for user
   */
  generateBackupCodes(count: number = 8): { codes: string[]; hashedCodes: string[] } {
    const codes = generateBackupCodes(count);
    const hashedCodes = codes.map((code) => hashBackupCode(code));
    return { codes, hashedCodes };
  }

  /**
   * Use backup code
   */
  useBackupCode(code: string, hashedCodes: string[]): { valid: boolean; remaining: number } {
    let remaining = hashedCodes.length;

    for (let i = 0; i < hashedCodes.length; i++) {
      try {
        if (verifyBackupCode(code, hashedCodes[i])) {
          // Mark as used by removing from array
          hashedCodes.splice(i, 1);
          remaining = hashedCodes.length;

          logger.info(`Backup code used successfully, ${remaining} remaining`);
          return { valid: true, remaining };
        }
      } catch (error) {
        // Continue checking other codes
      }
    }

    logger.warn('Invalid backup code provided');
    return { valid: false, remaining };
  }

  /**
   * Verify TOTP code
   */
  verifyTOTP(secretEncrypted: string, code: string): boolean {
    try {
      const secret = decryptSecret(secretEncrypted, this.masterKey);
      return verifyTOTPCode(secret, code);
    } catch (error) {
      logger.error('Error verifying TOTP', error);
      return false;
    }
  }

  /**
   * Get current TOTP code (for testing)
   */
  getCurrentCode(secretEncrypted: string): { code: string; expiresIn: number } {
    try {
      const secret = decryptSecret(secretEncrypted, this.masterKey);
      return generateTOTPCode(secret);
    } catch (error) {
      logger.error('Error getting current code', error);
      throw error;
    }
  }

  /**
   * Create MFA data object for storage
   */
  createMFAData(secretEncrypted: string, backupCodes: string[]): {
    mfaEnabled: boolean;
    secretEncrypted: string;
    backupCodes: string[];
    enabledAt: Date;
  } {
    return {
      mfaEnabled: true,
      secretEncrypted,
      backupCodes,
      enabledAt: new Date(),
    };
  }

  /**
   * Disable MFA
   */
  disableMFA(): { mfaEnabled: boolean } {
    logger.info('MFA disabled for user');
    return {
      mfaEnabled: false,
    };
  }
}

export const mfaManager = new MFAManager();
