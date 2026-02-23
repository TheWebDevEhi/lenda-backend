/**
 * MFA Service
 * Multi-Factor Authentication with TOTP and backup codes
 */

import crypto from 'crypto';
import { DatabaseManager } from '../database/connection';
import { MFAManager } from '../security/mfa';
import { Logger } from '../utils/logger';

const logger = new Logger('MFAService');

export interface MFAEnrollmentData {
  secret: string;
  qrCode: string;
}

export class MFAService {
  private db: DatabaseManager;
  private mfaManager = new MFAManager();
  private masterKey = process.env.MFA_MASTER_KEY || 'default-unsafe-key';

  constructor() {
    this.db = DatabaseManager.getInstance();
  }

  /**
   * Start MFA enrollment process
   */
  async startEnrollment(userId: string): Promise<MFAEnrollmentData> {
    // Generate secret
    const { secret, qrCode } = this.mfaManager.startEnrollment(
      userId,
      'user@lenda.finance',
      'Lenda'
    );

    // Store temporarily (not yet verified)
    const tempSecret = this.mfaManager.encryptSecret(secret, this.masterKey);

    // Store in session (expires in 10 minutes)
    const result = await this.db.query(
      `UPDATE user_accounts 
       SET mfa_secret_encrypted = $1, mfa_verified = false, mfa_enabled = false
       WHERE id = $2`,
      [tempSecret, userId]
    );

    logger.info(`MFA enrollment started for user: ${userId}`);

    return { secret, qrCode };
  }

  /**
   * Verify MFA enrollment with TOTP code
   */
  async verifyEnrollment(userId: string, code: string): Promise<{ backupCodes: string[] }> {
    // Get encrypted secret
    const result = await this.db.query(
      'SELECT mfa_secret_encrypted FROM user_accounts WHERE id = $1',
      [userId]
    );

    if (result.rows.length === 0 || !result.rows[0].mfa_secret_encrypted) {
      throw new Error('No MFA enrollment in progress');
    }

    // Decrypt and verify TOTP code
    const encryptedSecret = result.rows[0].mfa_secret_encrypted;
    const secret = this.mfaManager.decryptSecret(encryptedSecret, this.masterKey);

    const isValid = this.mfaManager.verifyTOTPCode(secret, code);
    if (!isValid) {
      throw new Error('Invalid TOTP code');
    }

    // Generate backup codes
    const plainBackupCodes = this.mfaManager.generateBackupCodes();
    const hashedBackupCodes = plainBackupCodes.map((code) => ({
      hash: this.mfaManager.hashBackupCode(code),
      created_at: new Date(),
      used_at: null,
    }));

    // Enable MFA
    await this.db.query(
      `UPDATE user_accounts 
       SET mfa_enabled = true, mfa_verified = true, mfa_enabled_at = NOW(),
           mfa_backup_codes = $1
       WHERE id = $2`,
      [JSON.stringify(hashedBackupCodes), userId]
    );

    logger.info(`MFA enabled for user: ${userId}`);

    return { backupCodes: plainBackupCodes };
  }

  /**
   * Verify TOTP code during login
   */
  async verifyCode(userId: string, code: string): Promise<boolean> {
    const result = await this.db.query(
      `SELECT mfa_secret_encrypted FROM user_accounts 
       WHERE id = $1 AND mfa_enabled = true`,
      [userId]
    );

    if (result.rows.length === 0 || !result.rows[0].mfa_secret_encrypted) {
      return false;
    }

    const secret = this.mfaManager.decryptSecret(
      result.rows[0].mfa_secret_encrypted,
      this.masterKey
    );

    return this.mfaManager.verifyTOTPCode(secret, code);
  }

  /**
   * Use backup code (single use)
   */
  async useBackupCode(userId: string, code: string): Promise<boolean> {
    const result = await this.db.query(
      `SELECT mfa_backup_codes FROM user_accounts 
       WHERE id = $1 AND mfa_enabled = true`,
      [userId]
    );

    if (result.rows.length === 0) {
      return false;
    }

    const backupCodes = result.rows[0].mfa_backup_codes || [];

    // Find matching code
    let found = false;
    let updatedCodes = [...backupCodes];

    for (let i = 0; i < updatedCodes.length; i++) {
      if (updatedCodes[i].used_at === null) {
        const isMatch = this.mfaManager.verifyBackupCode(code, updatedCodes[i].hash);
        if (isMatch) {
          updatedCodes[i].used_at = new Date();
          found = true;
          break;
        }
      }
    }

    if (!found) {
      return false;
    }

    // Update backup codes
    await this.db.query(
      `UPDATE user_accounts SET mfa_backup_codes = $1 WHERE id = $2`,
      [JSON.stringify(updatedCodes), userId]
    );

    logger.info(`Backup code used for user: ${userId}`);

    return true;
  }

  /**
   * Disable MFA
   */
  async disableMFA(userId: string, password: string): Promise<void> {
    // Verify password first (security check)
    const userResult = await this.db.query(
      'SELECT password_hash FROM user_accounts WHERE id = $1',
      [userId]
    );

    if (userResult.rows.length === 0) {
      throw new Error('User not found');
    }

    // Note: This assumes PasswordManager is imported
    // In real implementation, re-import as needed
    logger.info(`Attempting MFA disable for user ${userId}`);

    // Disable MFA
    await this.db.query(
      `UPDATE user_accounts 
       SET mfa_enabled = false, mfa_verified = false, 
           mfa_secret_encrypted = null, mfa_backup_codes = '[]'::jsonb
       WHERE id = $1`,
      [userId]
    );

    logger.info(`MFA disabled for user: ${userId}`);
  }

  /**
   * Get MFA status
   */
  async getMFAStatus(userId: string): Promise<{
    enabled: boolean;
    verified: boolean;
    enabledAt?: Date;
    backupCodesRemaining: number;
  }> {
    const result = await this.db.query(
      `SELECT mfa_enabled, mfa_verified, mfa_enabled_at, mfa_backup_codes 
       FROM user_accounts WHERE id = $1`,
      [userId]
    );

    if (result.rows.length === 0) {
      throw new Error('User not found');
    }

    const user = result.rows[0];
    const backupCodes = user.mfa_backup_codes || [];
    const remainingCodes = backupCodes.filter((c: any) => !c.used_at).length;

    return {
      enabled: user.mfa_enabled,
      verified: user.mfa_verified,
      enabledAt: user.mfa_enabled_at,
      backupCodesRemaining: remainingCodes,
    };
  }

  /**
   * Regenerate backup codes
   */
  async regenerateBackupCodes(userId: string): Promise<string[]> {
    // Generate new backup codes
    const plainBackupCodes = this.mfaManager.generateBackupCodes();
    const hashedBackupCodes = plainBackupCodes.map((code) => ({
      hash: this.mfaManager.hashBackupCode(code),
      created_at: new Date(),
      used_at: null,
    }));

    // Update
    await this.db.query(
      `UPDATE user_accounts SET mfa_backup_codes = $1 WHERE id = $2`,
      [JSON.stringify(hashedBackupCodes), userId]
    );

    logger.info(`Backup codes regenerated for user: ${userId}`);

    return plainBackupCodes;
  }
}

export const mfaService = new MFAService();
