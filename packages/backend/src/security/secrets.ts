/**
 * Secrets Management Module
 * Handles encryption, rotation, and audit trails for sensitive data
 */

import crypto from 'crypto';
import { Logger } from '../utils/logger';
import { DatabaseManager } from '../database/connection';

export interface SecretMetadata {
  id: string;
  name: string;
  version: number;
  createdAt: Date;
  rotatedAt?: Date;
  expiresAt?: Date;
  accessCount: number;
  lastAccessedAt?: Date;
}

export interface SecretAuditLog {
  id: string;
  secretId: string;
  action: 'created' | 'accessed' | 'rotated' | 'revoked';
  userId?: string;
  ipAddress?: string;
  timestamp: Date;
}

export class SecretsManager {
  private logger: Logger;
  private db: DatabaseManager;
  private masterKey: Buffer;
  private encryptionAlgorithm = 'aes-256-cbc';

  constructor(masterKey?: string) {
    this.logger = new Logger('SecretsManager');
    this.db = DatabaseManager.getInstance();

    // Initialize master key from environment or parameter
    if (!masterKey && !process.env.MASTER_KEY) {
      throw new Error('MASTER_KEY environment variable or constructor parameter is required');
    }

    this.masterKey = Buffer.from(masterKey || process.env.MASTER_KEY!, 'hex');

    if (this.masterKey.length !== 32) {
      throw new Error('MASTER_KEY must be 32 bytes (64 hex characters)');
    }
  }

  /**
   * Store a secret with encryption and versioning
   */
  public async storeSecret(
    name: string,
    value: string,
    expiresIn?: number
  ): Promise<SecretMetadata> {
    try {
      this.logger.info(`Storing secret: ${name}`);

      const secretId = crypto.randomUUID();
      const iv = crypto.randomBytes(16);
      const cipher = crypto.createCipheriv(this.encryptionAlgorithm, this.masterKey, iv);

      let encrypted = cipher.update(value, 'utf-8', 'hex');
      encrypted += cipher.final('hex');

      const encryptedValue = `${iv.toString('hex')}:${encrypted}`;
      const expiresAt = expiresIn ? new Date(Date.now() + expiresIn) : null;

      await this.db.query(
        `INSERT INTO secrets (id, name, encrypted_value, version, expires_at, created_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [secretId, name, encryptedValue, 1, expiresAt, new Date()]
      );

      // Audit log
      await this.auditLogAction(secretId, 'created');

      return {
        id: secretId,
        name,
        version: 1,
        createdAt: new Date(),
        accessCount: 0,
      };
    } catch (error) {
      this.logger.error(`Failed to store secret ${name}`, error);
      throw error;
    }
  }

  /**
   * Retrieve and decrypt a secret
   */
  public async getSecret(secretId: string): Promise<string> {
    try {
      const result = await this.db.query(
        `SELECT encrypted_value, expires_at FROM secrets WHERE id = $1`,
        [secretId]
      );

      if (result.rows.length === 0) {
        throw new Error(`Secret not found: ${secretId}`);
      }

      const { encrypted_value, expires_at } = result.rows[0];

      // Check expiration
      if (expires_at && new Date() > expires_at) {
        await this.revokeSecret(secretId);
        throw new Error(`Secret expired: ${secretId}`);
      }

      // Decrypt
      const [ivHex, encrypted] = encrypted_value.split(':');
      const iv = Buffer.from(ivHex, 'hex');
      const decipher = crypto.createDecipheriv(this.encryptionAlgorithm, this.masterKey, iv);

      let decrypted = decipher.update(encrypted, 'hex', 'utf-8');
      decrypted += decipher.final('utf-8');

      // Update access count
      await this.db.query(
        `UPDATE secrets SET access_count = access_count + 1, last_accessed_at = NOW()
         WHERE id = $1`,
        [secretId]
      );

      // Audit log
      await this.auditLogAction(secretId, 'accessed');

      return decrypted;
    } catch (error) {
      this.logger.error(`Failed to retrieve secret ${secretId}`, error);
      throw error;
    }
  }

  /**
   * Rotate a secret (create new version)
   */
  public async rotateSecret(secretId: string, newValue: string): Promise<SecretMetadata> {
    try {
      this.logger.info(`Rotating secret: ${secretId}`);

      // Get current secret
      const result = await this.db.query(
        `SELECT name, version FROM secrets WHERE id = $1`,
        [secretId]
      );

      if (result.rows.length === 0) {
        throw new Error(`Secret not found: ${secretId}`);
      }

      const { name, version } = result.rows[0];
      const newVersion = version + 1;

      // Encrypt new value
      const iv = crypto.randomBytes(16);
      const cipher = crypto.createCipheriv(this.encryptionAlgorithm, this.masterKey, iv);

      let encrypted = cipher.update(newValue, 'utf-8', 'hex');
      encrypted += cipher.final('hex');

      const encryptedValue = `${iv.toString('hex')}:${encrypted}`;

      // Update secret
      await this.db.query(
        `UPDATE secrets SET encrypted_value = $1, version = $2, rotated_at = NOW()
         WHERE id = $3`,
        [encryptedValue, newVersion, secretId]
      );

      // Audit log
      await this.auditLogAction(secretId, 'rotated');

      return {
        id: secretId,
        name,
        version: newVersion,
        createdAt: new Date(),
        rotatedAt: new Date(),
      };
    } catch (error) {
      this.logger.error(`Failed to rotate secret ${secretId}`, error);
      throw error;
    }
  }

  /**
   * Revoke a secret (mark as inactive)
   */
  public async revokeSecret(secretId: string): Promise<void> {
    try {
      this.logger.info(`Revoking secret: ${secretId}`);

      await this.db.query(
        `UPDATE secrets SET is_revoked = true, revoked_at = NOW() WHERE id = $1`,
        [secretId]
      );

      await this.auditLogAction(secretId, 'revoked');
    } catch (error) {
      this.logger.error(`Failed to revoke secret ${secretId}`, error);
      throw error;
    }
  }

  /**
   * Get secret metadata without exposing the value
   */
  public async getSecretMetadata(secretId: string): Promise<SecretMetadata> {
    try {
      const result = await this.db.query(
        `SELECT id, name, version, created_at, rotated_at, expires_at, access_count, last_accessed_at
         FROM secrets WHERE id = $1`,
        [secretId]
      );

      if (result.rows.length === 0) {
        throw new Error(`Secret not found: ${secretId}`);
      }

      const row = result.rows[0];
      return {
        id: row.id,
        name: row.name,
        version: row.version,
        createdAt: row.created_at,
        rotatedAt: row.rotated_at,
        expiresAt: row.expires_at,
        accessCount: row.access_count,
        lastAccessedAt: row.last_accessed_at,
      };
    } catch (error) {
      this.logger.error(`Failed to get secret metadata ${secretId}`, error);
      throw error;
    }
  }

  /**
   * Log audit trail for secret access/changes
   */
  private async auditLogAction(
    secretId: string,
    action: 'created' | 'accessed' | 'rotated' | 'revoked',
    userId?: string,
    ipAddress?: string
  ): Promise<void> {
    try {
      const auditId = crypto.randomUUID();
      await this.db.query(
        `INSERT INTO secret_audit_logs (id, secret_id, action, user_id, ip_address, timestamp)
         VALUES ($1, $2, $3, $4, $5, NOW())`,
        [auditId, secretId, action, userId || null, ipAddress || null]
      );
    } catch (error) {
      this.logger.error(`Failed to log audit action for secret ${secretId}`, error);
      // Don't throw - audit logging should not fail the operation
    }
  }

  /**
   * Get audit logs for a secret
   */
  public async getAuditLog(secretId: string): Promise<SecretAuditLog[]> {
    try {
      const result = await this.db.query(
        `SELECT id, secret_id, action, user_id, ip_address, timestamp
         FROM secret_audit_logs WHERE secret_id = $1 ORDER BY timestamp DESC`,
        [secretId]
      );

      return result.rows.map((row) => ({
        id: row.id,
        secretId: row.secret_id,
        action: row.action,
        userId: row.user_id,
        ipAddress: row.ip_address,
        timestamp: row.timestamp,
      }));
    } catch (error) {
      this.logger.error(`Failed to get audit log for secret ${secretId}`, error);
      throw error;
    }
  }

  /**
   * Auto-rotate secrets that are due
   */
  public async autoRotateDueSecrets(): Promise<number> {
    try {
      this.logger.info('Checking for secrets due for rotation');

      const result = await this.db.query(
        `SELECT id, name FROM secrets
         WHERE rotated_at IS NULL OR rotated_at < NOW() - INTERVAL '90 days'
         AND is_revoked = false`,
        []
      );

      let rotatedCount = 0;

      for (const row of result.rows) {
        try {
          const newSecret = crypto.randomBytes(32).toString('hex');
          await this.rotateSecret(row.id, newSecret);
          rotatedCount++;
        } catch (error) {
          this.logger.error(`Failed to auto-rotate secret ${row.id}`, error);
        }
      }

      this.logger.info(`Auto-rotated ${rotatedCount} secrets`);
      return rotatedCount;
    } catch (error) {
      this.logger.error('Failed to auto-rotate secrets', error);
      throw error;
    }
  }

  /**
   * Clean up expired secrets
   */
  public async cleanupExpiredSecrets(): Promise<number> {
    try {
      this.logger.info('Cleaning up expired secrets');

      const result = await this.db.query(
        `DELETE FROM secrets WHERE expires_at < NOW() RETURNING id`,
        []
      );

      this.logger.info(`Cleaned up ${result.rows.length} expired secrets`);
      return result.rows.length;
    } catch (error) {
      this.logger.error('Failed to cleanup expired secrets', error);
      throw error;
    }
  }
}

export default SecretsManager;
