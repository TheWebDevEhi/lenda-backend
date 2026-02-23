/**
 * Database Type Definitions
 * Core data structures for the lending platform
 */

/**
 * Vault Record
 * Stores 2-of-3 multisig vault information for a user
 */
export interface Vault {
  id: string;
  userId: string;
  vaultAddress: string; // 2-of-3 multisig P2WSH address
  publicKeyA: string; // User's public key (Key A)
  publicKeyB: string; // Platform's public key (Key B)
  publicKeyC: string; // Auditor's public key (Key C)
  witnessScript: string; // Hex-encoded witness script for vault
  redeemScript: string; // Hex-encoded redeem script for vault
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Loan Record
 * Tracks loan information and cross-chain references
 */
export interface Loan {
  id: string;
  userId: string;
  vaultId: string;
  status: 'active' | 'repaid' | 'liquidated' | 'defaulted';
  
  // Bitcoin-side information
  collateralUtxo: string; // Format: "txid:vout"
  collateralAsset: string; // BRC-20 token identifier
  collateralAmount: string; // Amount in satoshis or BRC-20 units
  collateralValueUsd: number; // USD value at time of deposit
  
  // Arbitrum-side information
  loanAmount: string; // USDC amount (in wei)
  arbitrumWallet: string; // User's Arbitrum/EVM wallet
  issuanceTxHash: string; // Arbitrum transaction hash for USDC issuance
  
  // LTV Information
  ltvPercentAtIssuance: number; // MAX_LTV_PERCENT snapshot at time of loan
  currentLtvPercent: number; // Current LTV ratio (updated during monitoring)
  
  // Status tracking
  confirmations: number; // Bitcoin confirmations count
  isConfirmed: boolean; // Whether collateral is sufficiently confirmed
  
  // Dates
  createdAt: Date;
  updatedAt: Date;
  confirmedAt?: Date;
  repaidAt?: Date;
  liquidatedAt?: Date;
}

/**
 * UTXO Record
 * Tracks Bitcoin UTXO states for vaults
 */
export interface Utxo {
  id: string;
  vaultId: string;
  txid: string;
  vout: number;
  amount: string; // In satoshis
  isSpent: boolean;
  scriptPubKey: string;
  createdAt: Date;
  spentAt?: Date;
  spentInTxid?: string;
}

/**
 * BRC-20 Inscription
 * Tracks BRC-20 token transfers and balances
 */
export interface Brc20Inscription {
  id: string;
  utxoId: string;
  inscriptionId: string;
  tokenTicker: string;
  tokenAmount: string;
  tokenDecimals: number;
  createdAt: Date;
}

/**
 * Spent UTXO Registry
 * Prevents replay attacks by tracking spent UTXOs
 */
export interface SpentUtxoRegistry {
  id: string;
  txid: string;
  vout: number;
  spendingTxid: string;
  spentAt: Date;
  createdAt: Date;
}

/**
 * Platform Configuration
 * Runtime-adjustable settings
 */
export interface PlatformConfig {
  id: string;
  key: string; // e.g., "MAX_LTV_PERCENT"
  value: string | number | boolean;
  updatedAt: Date;
}

/**
 * PSBT History
 * Audit trail of all PSBT operations
 */
export interface PsbtHistory {
  id: string;
  loanId: string;
  operation: 'collateral_release' | 'liquidation' | 'vault_creation';
  psbtHex: string;
  signatureCount: number;
  signed: boolean;
  broadcasted: boolean;
  broadcastTxid?: string;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Liquidation Event
 * Records liquidation execution attempts and results
 */
export interface LiquidationEvent {
  id: string;
  loanId: string;
  triggeredAt: Date;
  triggerLtvPercent: number;
  currentCollateralValueUsd: number;
  currentLoanValueUsd: number;
  status: 'initiated' | 'auditor_verification' | 'auditor_rejected' | 'signed' | 'broadcasted' | 'confirmed' | 'failed';
  psbtHistoryId?: string;
  liquidationTxid?: string;
  liquidationAddress: string;
  errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * User Account
 * Platform user information
 */
export interface UserAccount {
  id: string;
  bitcoinAddress: string; // User's receiving address
  arbitrumAddress: string; // User's Arbitrum wallet
  publicKeyA: string; // User's public key for multisig
  totalLoansIssued: number;
  totalCollateralDeposited: string; // In USD equivalent
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Audit Log
 * Comprehensive audit trail
 */
export interface AuditLog {
  id: string;
  userId?: string;
  action: string;
  details: Record<string, any>;
  severity: 'info' | 'warning' | 'error' | 'critical';
  createdAt: Date;
}

