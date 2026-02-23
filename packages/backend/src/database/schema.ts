/**
 * PostgreSQL Schema Definition
 * SQL DDL for creating all required tables
 */

export const SCHEMA_INIT = `
-- User Accounts
CREATE TABLE IF NOT EXISTS user_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bitcoin_address VARCHAR(255) NOT NULL UNIQUE,
  arbitrum_address VARCHAR(255) NOT NULL,
  public_key_a VARCHAR(255) NOT NULL UNIQUE,
  total_loans_issued INTEGER DEFAULT 0,
  total_collateral_deposited NUMERIC(20, 2) DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Vaults (2-of-3 Multisig)
CREATE TABLE IF NOT EXISTS vaults (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES user_accounts(id) ON DELETE CASCADE,
  vault_address VARCHAR(255) NOT NULL UNIQUE,
  public_key_a VARCHAR(255) NOT NULL,
  public_key_b VARCHAR(255) NOT NULL,
  public_key_c VARCHAR(255) NOT NULL,
  witness_script TEXT NOT NULL,
  redeem_script TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  INDEX idx_vault_user_id (user_id),
  INDEX idx_vault_address (vault_address)
);

-- UTXOs
CREATE TABLE IF NOT EXISTS utxos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vault_id UUID NOT NULL REFERENCES vaults(id) ON DELETE CASCADE,
  txid VARCHAR(255) NOT NULL,
  vout INTEGER NOT NULL,
  amount NUMERIC(20, 0) NOT NULL,
  is_spent BOOLEAN DEFAULT FALSE,
  script_pub_key TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  spent_at TIMESTAMP,
  spent_in_txid VARCHAR(255),
  UNIQUE(txid, vout),
  INDEX idx_utxo_vault_id (vault_id),
  INDEX idx_utxo_spent (is_spent)
);

-- BRC-20 Inscriptions
CREATE TABLE IF NOT EXISTS brc20_inscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  utxo_id UUID NOT NULL REFERENCES utxos(id) ON DELETE CASCADE,
  inscription_id VARCHAR(255) NOT NULL UNIQUE,
  token_ticker VARCHAR(10) NOT NULL,
  token_amount NUMERIC(30, 0) NOT NULL,
  token_decimals INTEGER NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  INDEX idx_brc20_utxo_id (utxo_id),
  INDEX idx_brc20_ticker (token_ticker)
);

-- Loans
CREATE TABLE IF NOT EXISTS loans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES user_accounts(id) ON DELETE CASCADE,
  vault_id UUID NOT NULL REFERENCES vaults(id) ON DELETE CASCADE,
  status VARCHAR(50) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'repaid', 'liquidated', 'defaulted')),
  
  -- Bitcoin collateral
  collateral_utxo VARCHAR(255) NOT NULL,
  collateral_asset VARCHAR(50) NOT NULL,
  collateral_amount NUMERIC(30, 0) NOT NULL,
  collateral_value_usd NUMERIC(20, 2) NOT NULL,
  
  -- Arbitrum loan
  loan_amount NUMERIC(30, 0) NOT NULL,
  arbitrum_wallet VARCHAR(255) NOT NULL,
  issuance_tx_hash VARCHAR(255) NOT NULL UNIQUE,
  
  -- LTV tracking
  ltv_percent_at_issuance NUMERIC(5, 2) NOT NULL,
  current_ltv_percent NUMERIC(5, 2) NOT NULL,
  
  -- Confirmation tracking
  confirmations INTEGER DEFAULT 0,
  is_confirmed BOOLEAN DEFAULT FALSE,
  
  -- Timestamps
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  confirmed_at TIMESTAMP,
  repaid_at TIMESTAMP,
  liquidated_at TIMESTAMP,
  
  INDEX idx_loan_user_id (user_id),
  INDEX idx_loan_vault_id (vault_id),
  INDEX idx_loan_status (status),
  INDEX idx_loan_created_at (created_at)
);

-- Spent UTXO Registry (Replay Attack Prevention)
CREATE TABLE IF NOT EXISTS spent_utxo_registry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  txid VARCHAR(255) NOT NULL,
  vout INTEGER NOT NULL,
  spending_txid VARCHAR(255) NOT NULL,
  spent_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  UNIQUE(txid, vout),
  INDEX idx_spent_utxo_txid (txid)
);

-- Platform Configuration
CREATE TABLE IF NOT EXISTS platform_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key VARCHAR(255) NOT NULL UNIQUE,
  value TEXT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  INDEX idx_config_key (key)
);

-- PSBT History (Audit Trail)
CREATE TABLE IF NOT EXISTS psbt_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id UUID NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  operation VARCHAR(50) NOT NULL CHECK (operation IN ('collateral_release', 'liquidation', 'vault_creation')),
  psbt_hex TEXT NOT NULL,
  signature_count INTEGER DEFAULT 0,
  signed BOOLEAN DEFAULT FALSE,
  broadcasted BOOLEAN DEFAULT FALSE,
  broadcast_txid VARCHAR(255),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  INDEX idx_psbt_loan_id (loan_id),
  INDEX idx_psbt_operation (operation)
);

-- Liquidation Events
CREATE TABLE IF NOT EXISTS liquidation_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id UUID NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  triggered_at TIMESTAMP NOT NULL,
  trigger_ltv_percent NUMERIC(5, 2) NOT NULL,
  current_collateral_value_usd NUMERIC(20, 2) NOT NULL,
  current_loan_value_usd NUMERIC(20, 2) NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'initiated' CHECK (status IN ('initiated', 'auditor_verification', 'auditor_rejected', 'signed', 'broadcasted', 'confirmed', 'failed')),
  psbt_history_id UUID REFERENCES psbt_history(id),
  liquidation_txid VARCHAR(255),
  liquidation_address VARCHAR(255) NOT NULL,
  error_message TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  INDEX idx_liquidation_loan_id (loan_id),
  INDEX idx_liquidation_status (status),
  INDEX idx_liquidation_created_at (created_at)
);

-- Audit Log
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES user_accounts(id) ON DELETE SET NULL,
  action VARCHAR(255) NOT NULL,
  details JSONB NOT NULL DEFAULT '{}',
  severity VARCHAR(20) NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'error', 'critical')),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  INDEX idx_audit_user_id (user_id),
  INDEX idx_audit_action (action),
  INDEX idx_audit_severity (severity),
  INDEX idx_audit_created_at (created_at)
);
`;

/**
 * Migration version table for tracking applied migrations
 */
export const MIGRATION_TABLE = `
CREATE TABLE IF NOT EXISTS migrations (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL UNIQUE,
  applied_at TIMESTAMP NOT NULL DEFAULT NOW()
);
`;
