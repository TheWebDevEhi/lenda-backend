/**
 * Email/Password Authentication Service
 * Handles user signup, login, password management with database persistence
 */

import crypto from 'crypto';
import { DatabaseManager } from '../database/connection';
import { PasswordManager, PasswordResetManager } from '../security/password';
import { MFAManager } from '../security/mfa';
import { Logger } from '../utils/logger';

const logger = new Logger('AuthService');

export interface AuthUser {
  id: string;
  email: string;
  bitDOMINOAddress?: string;
  arbitrumAddress?: string;
  mfaEnabled: boolean;
  isEmailVerified: boolean;
  isActive: boolean;
  createdAt: Date;
}

export interface SignupData {
  email: string;
  password: string;
  passwordConfirm: string;
  bitcoinAddress?: string;
}

export interface LoginData {
  email: string;
  password: string;
  mfaCode?: string;
}

export class AuthService {
  private db: DatabaseManager;
  private passwordManager = PasswordManager;
  private resetManager = new PasswordResetManager();
  private mfaManager = new MFAManager();

  constructor() {
    this.db = DatabaseManager.getInstance();
  }

  /**
   * Register new user with email/password
   */
  async signup(data: SignupData): Promise<{ userId: string; requiresMFA: boolean }> {
    // Validate input
    if (!data.email || !data.password) {
      throw new Error('Email and password required');
    }

    if (data.password !== data.passwordConfirm) {
      throw new Error('Passwords do not match');
    }

    // Validate password complexity
    const validation = this.passwordManager.validateComplexity(data.password);
    if (!validation.valid) {
      throw new Error(`Password requirements: ${validation.errors.join(', ')}`);
    }

    // Check if user already exists
    const existing = await this.db.query(
      'SELECT id FROM user_accounts WHERE email = $1',
      [data.email]
    );

    if (existing.rows.length > 0) {
      throw new Error('Email already registered');
    }

    // Hash password
    const { hash } = this.passwordManager.hashPassword(data.password);

    // Generate verification token (for future email verification)
    const verificationToken = crypto.randomBytes(32).toString('hex');

    // Create user
    const result = await this.db.query(
      `INSERT INTO user_accounts (
        email, password_hash, password_history, 
        last_password_change, is_email_verified, 
        bitcoin_address, is_active, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())
      RETURNING id`,
      [
        data.email,
        hash,
        JSON.stringify([{ hash, createdAt: new Date() }]),
        new Date(),
        false,
        data.bitcoinAddress || null,
        true,
      ]
    );

    const userId = result.rows[0].id;

    logger.info(`User registered: ${data.email} (${userId})`);

    return { userId, requiresMFA: false };
  }

  /**
   * Authenticate user with email/password
   */
  async login(data: LoginData): Promise<{
    userId: string;
    email: string;
    requiresMFA: boolean;
    accessToken: string;
    refreshToken: string;
  }> {
    if (!data.email || !data.password) {
      throw new Error('Email and password required');
    }

    // Get user
    const userResult = await this.db.query(
      `SELECT id, email, password_hash, mfa_enabled, locked_until, 
              failed_login_attempts FROM user_accounts WHERE email = $1`,
      [data.email]
    );

    if (userResult.rows.length === 0) {
      logger.warn(`Login attempt for non-existent user: ${data.email}`);
      throw new Error('Invalid email or password');
    }

    const user = userResult.rows[0];

    // Check if account is locked
    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      throw new Error('Account temporarily locked. Try again later.');
    }

    // Verify password
    const isValid = this.passwordManager.verifyPassword(data.password, user.password_hash);
    if (!isValid) {
      // Update failed attempts
      const newAttempts = (user.failed_login_attempts || 0) + 1;
      const lockedUntil = newAttempts >= 5 ? new Date(Date.now() + 30 * 60 * 1000) : null;

      await this.db.query(
        `UPDATE user_accounts 
         SET failed_login_attempts = $1, last_failed_login = NOW(), locked_until = $2 
         WHERE id = $3`,
        [newAttempts, lockedUntil, user.id]
      );

      logger.warn(`Failed login attempt #${newAttempts} for ${data.email}`);
      throw new Error('Invalid email or password');
    }

    // Clear failed attempts
    await this.db.query(
      `UPDATE user_accounts 
       SET failed_login_attempts = 0, last_login = NOW() 
       WHERE id = $1`,
      [user.id]
    );

    // If MFA enabled, require TOTP code
    if (user.mfa_enabled) {
      if (!data.mfaCode) {
        return {
          userId: user.id,
          email: user.email,
          requiresMFA: true,
          accessToken: '',
          refreshToken: '',
        };
      }

      // Verify TOTP code
      const mfaResult = await this.db.query(
        'SELECT mfa_secret_encrypted FROM user_accounts WHERE id = $1',
        [user.id]
      );

      if (!mfaResult.rows[0].mfa_secret_encrypted) {
        throw new Error('MFA not properly configured');
      }

      const secret = this.mfaManager.decryptSecret(
        mfaResult.rows[0].mfa_secret_encrypted,
        process.env.MFA_MASTER_KEY || 'default-unsafe-key'
      );

      const isValidCode = this.mfaManager.verifyTOTPCode(secret, data.mfaCode);
      if (!isValidCode) {
        throw new Error('Invalid TOTP code');
      }
    }

    // Generate tokens
    const accessToken = crypto.randomBytes(32).toString('hex');
    const refreshToken = crypto.randomBytes(32).toString('hex');

    // Store session
    const sessionData = {
      accessToken,
      refreshToken,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
    };

    await this.db.query(
      `UPDATE user_accounts 
       SET session_tokens = session_tokens || $1::jsonb 
       WHERE id = $2`,
      [JSON.stringify([sessionData]), user.id]
    );

    logger.info(`User logged in: ${user.email}`);

    return {
      userId: user.id,
      email: user.email,
      requiresMFA: false,
      accessToken,
      refreshToken,
    };
  }

  /**
   * Change user password
   */
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    // Get user
    const userResult = await this.db.query(
      'SELECT password_hash, password_history FROM user_accounts WHERE id = $1',
      [userId]
    );

    if (userResult.rows.length === 0) {
      throw new Error('User not found');
    }

    const user = userResult.rows[0];
    const passwordHistory = user.password_history || [];

    // Verify current password
    if (!this.passwordManager.verifyPassword(currentPassword, user.password_hash)) {
      throw new Error('Current password incorrect');
    }

    // Validate new password
    const validation = this.passwordManager.validateComplexity(newPassword);
    if (!validation.valid) {
      throw new Error(`Password requirements: ${validation.errors.join(', ')}`);
    }

    // Check password history (no reuse)
    if (this.passwordManager.isInHistory(newPassword, user.password_hash)) {
      throw new Error('Cannot reuse recently used passwords');
    }

    // Hash new password
    const { hash } = this.passwordManager.hashPassword(newPassword);
    const newHistory = [{ hash, createdAt: new Date() }, ...passwordHistory].slice(0, 5);

    // Update
    await this.db.query(
      `UPDATE user_accounts 
       SET password_hash = $1, password_history = $2, last_password_change = NOW() 
       WHERE id = $3`,
      [hash, JSON.stringify(newHistory), userId]
    );

    logger.info(`Password changed for user: ${userId}`);
  }

  /**
   * Request password reset
   */
  async requestPasswordReset(email: string): Promise<{ resetToken: string }> {
    // Get user
    const userResult = await this.db.query(
      'SELECT id FROM user_accounts WHERE email = $1',
      [email]
    );

    if (userResult.rows.length === 0) {
      // Don't leak whether email exists
      logger.info(`Password reset requested for non-existent email: ${email}`);
      return { resetToken: '' };
    }

    const userId = userResult.rows[0].id;

    // Generate reset token
    const { token, expiresAt } = this.resetManager.createToken(email);

    // Store token
    await this.db.query(
      `UPDATE user_accounts 
       SET password_reset_token = $1, password_reset_token_expires = $2 
       WHERE id = $3`,
      [token, expiresAt, userId]
    );

    logger.info(`Password reset requested for: ${email}`);

    // In production, send email with reset token
    return { resetToken: token };
  }

  /**
   * Reset password with token
   */
  async resetPassword(email: string, token: string, newPassword: string): Promise<void> {
    // Validate new password
    const validation = this.passwordManager.validateComplexity(newPassword);
    if (!validation.valid) {
      throw new Error(`Password requirements: ${validation.errors.join(', ')}`);
    }

    // Get user and verify token
    const userResult = await this.db.query(
      `SELECT id, password_reset_token, password_reset_token_expires 
       FROM user_accounts WHERE email = $1`,
      [email]
    );

    if (userResult.rows.length === 0) {
      throw new Error('User not found');
    }

    const user = userResult.rows[0];

    if (user.password_reset_token !== token) {
      throw new Error('Invalid reset token');
    }

    if (new Date(user.password_reset_token_expires) < new Date()) {
      throw new Error('Reset token expired');
    }

    // Hash new password
    const { hash } = this.passwordManager.hashPassword(newPassword);

    // Update
    await this.db.query(
      `UPDATE user_accounts 
       SET password_hash = $1, password_reset_token = NULL, 
           password_reset_token_expires = NULL, last_password_change = NOW() 
       WHERE id = $2`,
      [hash, user.id]
    );

    logger.info(`Password reset for: ${email}`);
  }

  /**
   * Get user profile
   */
  async getUserProfile(userId: string): Promise<AuthUser | null> {
    const result = await this.db.query(
      `SELECT id, email, bitcoin_address, arbitrum_address, mfa_enabled, 
              is_email_verified, is_active, created_at FROM user_accounts WHERE id = $1`,
      [userId]
    );

    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0];
    return {
      id: row.id,
      email: row.email,
      bitDOMINOAddress: row.bitcoin_address,
      arbitrumAddress: row.arbitrum_address,
      mfaEnabled: row.mfa_enabled,
      isEmailVerified: row.is_email_verified,
      isActive: row.is_active,
      createdAt: row.created_at,
    };
  }

  /**
   * Verify session token
   */
  async verifySessionToken(userId: string, token: string): Promise<boolean> {
    const result = await this.db.query(
      'SELECT session_tokens FROM user_accounts WHERE id = $1',
      [userId]
    );

    if (result.rows.length === 0) {
      return false;
    }

    const sessions = result.rows[0].session_tokens || [];

    for (const session of sessions) {
      if (
        session.accessToken === token &&
        new Date(session.expiresAt) > new Date()
      ) {
        return true;
      }
    }

    return false;
  }

  /**
   * Logout user
   */
  async logout(userId: string, accessToken: string): Promise<void> {
    await this.db.query(
      `UPDATE user_accounts 
       SET session_tokens = session_tokens - (
         SELECT jsonb_array_elements(session_tokens)
         WHERE accessToken = $2
       ) WHERE id = $1`,
      [userId, accessToken]
    );

    logger.info(`User logged out: ${userId}`);
  }
}

export const authService = new AuthService();
