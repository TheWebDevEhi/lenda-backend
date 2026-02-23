/**
 * Request/Response Data Transfer Objects (DTOs)
 * Type-safe request and response schemas
 */

// ============= Vault DTOs =============

export interface CreateVaultRequest {
  userId: string;
  publicKeyA: string;
  publicKeyB: string;
  publicKeyC: string;
}

export interface VaultResponse {
  vaultId: string;
  vaultAddress: string;
  publicKeyA: string;
  publicKeyB: string;
  publicKeyC: string;
  createdAt: string;
}

export interface VaultDetailResponse extends VaultResponse {
  balance: string; // In satoshis
}

export interface UtxoResponse {
  utxoId: string;
  txid: string;
  vout: number;
  amount: string;
  isSpent: boolean;
  brc20?: {
    inscriptionId: string;
    tokenTicker: string;
    tokenAmount: string;
    tokenDecimals: number;
  };
}

export interface VaultUtxosResponse {
  utxos: UtxoResponse[];
  total: number;
  vaultAddress: string;
}

// ============= Loan DTOs =============

export interface IssueLoanRequest {
  vaultId: string;
  loanAmount: string; // In wei (USDC has 6 decimals)
  arbitrumWallet: string;
}

export interface LoanResponse {
  loanId: string;
  vaultId: string;
  status: 'active' | 'repaid' | 'liquidated' | 'defaulted';
  loanAmount: string;
  collateralValueUsd: number;
  collateralAsset: string;
  ltvPercentAtIssuance: number;
  currentLtvPercent: number;
  confirmations: number;
  isConfirmed: boolean;
  issuanceTxHash: string;
  createdAt: string;
}

export interface LoanDetailResponse extends LoanResponse {
  arbitrumWallet: string;
  collateralUtxo: string;
  collateralAmount: string;
  confirmedAt?: string;
  repaidAt?: string;
  liquidatedAt?: string;
}

export interface UserLoansResponse {
  loans: LoanResponse[];
  total: number;
  userId: string;
}

export interface ReleaseLoanRequest {
  // No request body needed - identified by loanId in URL
}

export interface ReleaseLoanResponse {
  status: 'pending' | 'signed' | 'broadcasted';
  message: string;
  psbtForUserSigning?: string; // For user to co-sign
  transactionHash?: string;
}

// ============= Liquidation DTOs =============

export interface LiquidationEventResponse {
  eventId: string;
  loanId: string;
  triggeredAt: string;
  triggerLtvPercent: number;
  status: 'initiated' | 'auditor_verification' | 'auditor_rejected' | 'signed' | 'broadcasted' | 'confirmed' | 'failed';
  liquidationTxid?: string;
  collateralValueUsd: number;
  loanValueUsd: number;
  errorMessage?: string;
}

export interface LoanLiquidationsResponse {
  events: LiquidationEventResponse[];
  total: number;
  loanId: string;
}

// ============= Admin DTOs =============

export interface PlatformConfigResponse {
  maxLtvPercent: number;
  liquidationCheckIntervalMinutes: number;
  minConfirmations: number;
}

export interface UpdatePlatformConfigRequest {
  maxLtvPercent?: number;
  liquidationCheckIntervalMinutes?: number;
}

export interface AdminStatsResponse {
  totalUsers: number;
  totalVaults: number;
  totalActiveLoans: number;
  totalCollateralValue: number;
  totalIssuedLoans: number;
  averageLtvPercent: number;
  liquidationEventsLast24h: number;
}

// ============= Auth DTOs =============

export interface LoginRequest {
  wallet: string; // Bitcoin or Arbitrum wallet address
  signature: string; // Signature from wallet
  message: string; // Message that was signed
  timestamp: number; // Signature timestamp
}

export interface LoginResponse {
  token: string;
  userId: string;
  expiresIn: number; // Seconds until expiry
}

export interface AuthUser {
  userId: string;
  wallet: string;
}

// ============= Error Response =============

export interface ErrorResponse {
  error: string;
  code: string;
  statusCode: number;
  details?: Record<string, any>;
  timestamp: string;
  requestId?: string;
}

// ============= Pagination =============

export interface PaginationParams {
  skip?: number;
  limit?: number;
  sort?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  skip: number;
  limit: number;
}
