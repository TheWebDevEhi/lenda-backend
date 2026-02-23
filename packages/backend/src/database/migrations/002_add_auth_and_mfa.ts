/**
 * Database Migration: Add Authentication and MFA columns
 * Adds email, password, MFA, session, and security columns to user_accounts table
 * 
 * Migration: 002_add_auth_and_mfa
 * Date: 2026-02-23
 */

import { Query } from 'pg';

export async function up(client: any): Promise<void> {
  const queries = [
    // Add authentication columns
    `ALTER TABLE user_accounts 
     ADD COLUMN IF NOT EXISTS email VARCHAR(255) UNIQUE,
     ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255),
     ADD COLUMN IF NOT EXISTS is_email_verified BOOLEAN DEFAULT FALSE,
     ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMP`;

    // Add password management columns
    `ALTER TABLE user_accounts 
     ADD COLUMN IF NOT EXISTS password_history JSONB DEFAULT '[]'::jsonb,
     ADD COLUMN IF NOT EXISTS last_password_change TIMESTAMP,
     ADD COLUMN IF NOT EXISTS password_reset_token VARCHAR(255),
     ADD COLUMN IF NOT EXISTS password_reset_token_expires TIMESTAMP`;

    // Add login security columns
    `ALTER TABLE user_accounts 
     ADD COLUMN IF NOT EXISTS failed_login_attempts INTEGER DEFAULT 0,
     ADD COLUMN IF NOT EXISTS last_failed_login TIMESTAMP,
     ADD COLUMN IF NOT EXISTS locked_until TIMESTAMP,
     ADD COLUMN IF NOT EXISTS last_login TIMESTAMP,
     ADD COLUMN IF NOT EXISTS last_login_ip VARCHAR(45)`;

    // Add MFA columns
    `ALTER TABLE user_accounts 
     ADD COLUMN IF NOT EXISTS mfa_enabled BOOLEAN DEFAULT FALSE,
     ADD COLUMN IF NOT EXISTS mfa_secret_encrypted TEXT,
     ADD COLUMN IF NOT EXISTS mfa_backup_codes JSONB DEFAULT '[]'::jsonb,
     ADD COLUMN IF NOT EXISTS mfa_enabled_at TIMESTAMP,
     ADD COLUMN IF NOT EXISTS mfa_verified BOOLEAN DEFAULT FALSE`;

    // Add session tracking
    `ALTER TABLE user_accounts 
     ADD COLUMN IF NOT EXISTS session_tokens JSONB DEFAULT '[]'::jsonb,
     ADD COLUMN IF NOT EXISTS last_activity TIMESTAMP`;

    // Add account status columns
    `ALTER TABLE user_accounts 
     ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE,
     ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMP`;

    // Create indexes for performance
    `CREATE INDEX IF NOT EXISTS idx_user_accounts_email 
     ON user_accounts(email) 
     WHERE email IS NOT NULL`;

    `CREATE INDEX IF NOT EXISTS idx_user_accounts_mfa_enabled 
     ON user_accounts(mfa_enabled) 
     WHERE mfa_enabled = true`;

    `CREATE INDEX IF NOT EXISTS idx_user_accounts_is_active 
     ON user_accounts(is_active)`;

    `CREATE INDEX IF NOT EXISTS idx_user_accounts_password_reset_token 
     ON user_accounts(password_reset_token) 
     WHERE password_reset_token IS NOT NULL`;

    `CREATE INDEX IF NOT EXISTS idx_user_accounts_locked_until 
     ON user_accounts(locked_until) 
     WHERE locked_until > NOW()`;
  ];

  for (const query of queries) {
    await client.query(query);
  }
}

export async function down(client: any): Promise<void> {
  const queries = [
    // Drop indexes
    `DROP INDEX IF EXISTS idx_user_accounts_locked_until`,
    `DROP INDEX IF EXISTS idx_user_accounts_password_reset_token`,
    `DROP INDEX IF EXISTS idx_user_accounts_is_active`,
    `DROP INDEX IF EXISTS idx_user_accounts_mfa_enabled`,
    `DROP INDEX IF EXISTS idx_user_accounts_email`,

    // Remove columns
    `ALTER TABLE user_accounts 
     DROP COLUMN IF EXISTS deactivated_at,
     DROP COLUMN IF EXISTS is_active,
     DROP COLUMN IF EXISTS last_activity,
     DROP COLUMN IF EXISTS session_tokens,
     DROP COLUMN IF EXISTS mfa_verified,
     DROP COLUMN IF EXISTS mfa_enabled_at,
     DROP COLUMN IF EXISTS mfa_backup_codes,
     DROP COLUMN IF EXISTS mfa_secret_encrypted,
     DROP COLUMN IF EXISTS mfa_enabled,
     DROP COLUMN IF EXISTS last_login_ip,
     DROP COLUMN IF EXISTS last_login,
     DROP COLUMN IF EXISTS locked_until,
     DROP COLUMN IF EXISTS last_failed_login,
     DROP COLUMN IF EXISTS failed_login_attempts,
     DROP COLUMN IF EXISTS password_reset_token_expires,
     DROP COLUMN IF EXISTS password_reset_token,
     DROP COLUMN IF EXISTS last_password_change,
     DROP COLUMN IF EXISTS password_history,
     DROP COLUMN IF EXISTS email_verified_at,
     DROP COLUMN IF EXISTS is_email_verified,
     DROP COLUMN IF EXISTS password_hash,
     DROP COLUMN IF EXISTS email`,
  ];

  for (const query of queries) {
    await client.query(query);
  }
}
