/**
 * Loan Management Service
 * Handles loan creation, tracking, and lifecycle management
 */

import { Logger } from '../utils/logger';
import { DatabaseManager } from '../database/connection';
import { Loan } from '../database/types';

export interface LoanIssuanceRequest {
  userId: string;
  vaultId: string;
  collateralUtxo: string;
  collateralAsset: string;
  collateralAmount: string;
  collateralValueUsd: number;
  loanAmount: string;
  arbitrumWallet: string;
  issuanceTxHash: string;
  ltvPercentAtIssuance: number;
}

export class LoanService {
  private logger: Logger;
  private db: DatabaseManager;

  constructor() {
    this.logger = new Logger('LoanService');
    this.db = DatabaseManager.getInstance();
  }

  /**
   * Creates a new loan record
   */
  public async issueLoan(request: LoanIssuanceRequest): Promise<Loan> {
    this.logger.info(`Issuing loan for user ${request.userId}`, {
      loanAmount: request.loanAmount,
      collateralValueUsd: request.collateralValueUsd,
    });

    try {
      const result = await this.db.query(
        `INSERT INTO loans (
          user_id, vault_id, status, collateral_utxo, collateral_asset,
          collateral_amount, collateral_value_usd, loan_amount, arbitrum_wallet,
          issuance_tx_hash, ltv_percent_at_issuance, current_ltv_percent,
          confirmations, is_confirmed
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
        RETURNING id, user_id, vault_id, status, collateral_utxo, collateral_asset,
                  collateral_amount, collateral_value_usd, loan_amount, arbitrum_wallet,
                  issuance_tx_hash, ltv_percent_at_issuance, current_ltv_percent,
                  confirmations, is_confirmed, created_at, updated_at, confirmed_at,
                  repaid_at, liquidated_at`,
        [
          request.userId,
          request.vaultId,
          'active',
          request.collateralUtxo,
          request.collateralAsset,
          request.collateralAmount,
          request.collateralValueUsd,
          request.loanAmount,
          request.arbitrumWallet,
          request.issuanceTxHash,
          request.ltvPercentAtIssuance,
          request.ltvPercentAtIssuance,
          0,
          false,
        ]
      );

      const row = result.rows[0];
      return this.mapRowToLoan(row);
    } catch (error) {
      this.logger.error(`Failed to issue loan for user ${request.userId}`, error);
      throw error;
    }
  }

  /**
   * Retrieves a loan by ID
   */
  public async getLoan(loanId: string): Promise<Loan | null> {
    const result = await this.db.query(
      `SELECT id, user_id, vault_id, status, collateral_utxo, collateral_asset,
              collateral_amount, collateral_value_usd, loan_amount, arbitrum_wallet,
              issuance_tx_hash, ltv_percent_at_issuance, current_ltv_percent,
              confirmations, is_confirmed, created_at, updated_at, confirmed_at,
              repaid_at, liquidated_at
       FROM loans WHERE id = $1`,
      [loanId]
    );

    if (result.rows.length === 0) return null;
    return this.mapRowToLoan(result.rows[0]);
  }

  /**
   * Gets all active loans
   */
  public async getActiveLoans(): Promise<Loan[]> {
    const result = await this.db.query(
      `SELECT id, user_id, vault_id, status, collateral_utxo, collateral_asset,
              collateral_amount, collateral_value_usd, loan_amount, arbitrum_wallet,
              issuance_tx_hash, ltv_percent_at_issuance, current_ltv_percent,
              confirmations, is_confirmed, created_at, updated_at, confirmed_at,
              repaid_at, liquidated_at
       FROM loans WHERE status = 'active'
       ORDER BY created_at ASC`
    );

    return result.rows.map((row) => this.mapRowToLoan(row));
  }

  /**
   * Gets loans for a specific user
   */
  public async getUserLoans(userId: string): Promise<Loan[]> {
    const result = await this.db.query(
      `SELECT id, user_id, vault_id, status, collateral_utxo, collateral_asset,
              collateral_amount, collateral_value_usd, loan_amount, arbitrum_wallet,
              issuance_tx_hash, ltv_percent_at_issuance, current_ltv_percent,
              confirmations, is_confirmed, created_at, updated_at, confirmed_at,
              repaid_at, liquidated_at
       FROM loans WHERE user_id = $1
       ORDER BY created_at DESC`,
      [userId]
    );

    return result.rows.map((row) => this.mapRowToLoan(row));
  }

  /**
   * Updates loan with new confirmation count
   */
  public async updateConfirmations(loanId: string, confirmations: number): Promise<void> {
    const isConfirmed = confirmations >= 6; // Bitcoin standard: 6 confirmations

    await this.db.query(
      `UPDATE loans
       SET confirmations = $1, is_confirmed = $2, confirmed_at = CASE WHEN $2 THEN NOW() ELSE confirmed_at END, updated_at = NOW()
       WHERE id = $3`,
      [confirmations, isConfirmed, loanId]
    );

    if (isConfirmed) {
      this.logger.info(`Loan ${loanId} confirmed with ${confirmations} confirmations`);
    }
  }

  /**
   * Marks a loan as repaid
   */
  public async markAsRepaid(loanId: string): Promise<Loan> {
    this.logger.info(`Marking loan ${loanId} as repaid`);

    const result = await this.db.query(
      `UPDATE loans
       SET status = 'repaid', repaid_at = NOW(), updated_at = NOW()
       WHERE id = $1
       RETURNING id, user_id, vault_id, status, collateral_utxo, collateral_asset,
                 collateral_amount, collateral_value_usd, loan_amount, arbitrum_wallet,
                 issuance_tx_hash, ltv_percent_at_issuance, current_ltv_percent,
                 confirmations, is_confirmed, created_at, updated_at, confirmed_at,
                 repaid_at, liquidated_at`,
      [loanId]
    );

    if (result.rows.length === 0) {
      throw new Error(`Loan not found: ${loanId}`);
    }

    return this.mapRowToLoan(result.rows[0]);
  }

  /**
   * Marks a loan as liquidated
   */
  public async markAsLiquidated(loanId: string): Promise<Loan> {
    this.logger.info(`Marking loan ${loanId} as liquidated`);

    const result = await this.db.query(
      `UPDATE loans
       SET status = 'liquidated', liquidated_at = NOW(), updated_at = NOW()
       WHERE id = $1
       RETURNING id, user_id, vault_id, status, collateral_utxo, collateral_asset,
                 collateral_amount, collateral_value_usd, loan_amount, arbitrum_wallet,
                 issuance_tx_hash, ltv_percent_at_issuance, current_ltv_percent,
                 confirmations, is_confirmed, created_at, updated_at, confirmed_at,
                 repaid_at, liquidated_at`,
      [loanId]
    );

    if (result.rows.length === 0) {
      throw new Error(`Loan not found: ${loanId}`);
    }

    return this.mapRowToLoan(result.rows[0]);
  }

  /**
   * Updates current LTV percentage
   */
  public async updateCurrentLtv(loanId: string, currentLtvPercent: number): Promise<void> {
    await this.db.query(
      `UPDATE loans
       SET current_ltv_percent = $1, updated_at = NOW()
       WHERE id = $2`,
      [currentLtvPercent, loanId]
    );
  }

  /**
   * Maps database row to Loan object
   */
  private mapRowToLoan(row: any): Loan {
    return {
      id: row.id,
      userId: row.user_id,
      vaultId: row.vault_id,
      status: row.status,
      collateralUtxo: row.collateral_utxo,
      collateralAsset: row.collateral_asset,
      collateralAmount: row.collateral_amount,
      collateralValueUsd: row.collateral_value_usd,
      loanAmount: row.loan_amount,
      arbitrumWallet: row.arbitrum_wallet,
      issuanceTxHash: row.issuance_tx_hash,
      ltvPercentAtIssuance: row.ltv_percent_at_issuance,
      currentLtvPercent: row.current_ltv_percent,
      confirmations: row.confirmations,
      isConfirmed: row.is_confirmed,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      confirmedAt: row.confirmed_at,
      repaidAt: row.repaid_at,
      liquidatedAt: row.liquidated_at,
    } as Loan;
  }
}
