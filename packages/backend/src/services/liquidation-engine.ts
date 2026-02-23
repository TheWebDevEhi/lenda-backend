/**
 * Liquidation Engine Service
 * Monitors active loans and triggers liquidation when LTV exceeds threshold
 */

import cron from 'node-cron';
import { Logger } from '../utils/logger';
import { DatabaseManager } from '../database/connection';
import { LoanService } from './loan';
import { PriceService } from './price';
import { getConfig } from '../utils/config';
import { LiquidationOrchestrator } from './liquidation-orchestrator';

export interface LiquidationConfig {
  cronSchedule: string; // Cron expression (e.g., '*/5 * * * *' for every 5 minutes)
}

export class LiquidationEngine {
  private logger: Logger;
  private db: DatabaseManager;
  private loanService: LoanService;
  private priceService: PriceService;
  private liquidationOrchestrator: LiquidationOrchestrator;
  private config: LiquidationConfig;
  private cronJob: cron.ScheduledTask | null = null;
  private isRunning: boolean = false;

  constructor(config?: LiquidationConfig) {
    this.logger = new Logger('LiquidationEngine');
    this.db = DatabaseManager.getInstance();
    this.loanService = new LoanService();
    this.priceService = new PriceService();
    this.liquidationOrchestrator = new LiquidationOrchestrator();

    // Default config: check every 5 minutes
    this.config = config || {
      cronSchedule: '*/5 * * * *',
    };
  }

  /**
   * Starts the liquidation engine
   */
  public start(): void {
    if (this.isRunning) {
      this.logger.warn('Liquidation engine already running');
      return;
    }

    this.isRunning = true;
    this.logger.info('Starting liquidation engine', {
      schedule: this.config.cronSchedule,
    });

    // Schedule the monitoring job
    this.cronJob = cron.schedule(this.config.cronSchedule, async () => {
      try {
        await this.monitorLoans();
      } catch (error) {
        this.logger.error('Error in liquidation monitoring job', error);
      }
    });
  }

  /**
   * Stops the liquidation engine
   */
  public stop(): void {
    if (this.cronJob) {
      this.cronJob.stop();
      this.cronJob = null;
    }
    this.isRunning = false;
    this.logger.info('Liquidation engine stopped');
  }

  /**
   * Main monitoring function - checks all active loans
   */
  private async monitorLoans(): Promise<void> {
    try {
      this.logger.debug('Running liquidation check...');

      // Get all active loans
      const loans = await this.loanService.getActiveLoans();
      this.logger.debug(`Checking ${loans.length} active loans`);

      const platformConfig = getConfig();
      const maxLtvPercent = platformConfig.platform.maxLtvPercent;

      for (const loan of loans) {
        await this.checkLoan(loan, maxLtvPercent);
      }
    } catch (error) {
      this.logger.error('Error monitoring loans', error);
    }
  }

  /**
   * Checks a single loan for liquidation eligibility
   */
  private async checkLoan(loan: any, maxLtvPercent: number): Promise<void> {
    try {
      // Get current collateral price
      const collateralPrice = await this.priceService.getTokenPrice(loan.collateral_asset);

      // Calculate current collateral value in USD
      const collateralAmount = Number(loan.collateral_amount);
      // Assuming collateral_amount is in smallest units, divide by decimals
      // For simplicity, assuming 8 decimals (SAT standard)
      const currentCollateralValueUsd = (collateralAmount / 1e8) * collateralPrice;

      // Calculate current loan value
      const loanAmountUsdc = Number(loan.loan_amount) / 1e6; // USDC has 6 decimals
      const currentLoanValueUsd = loanAmountUsdc; // 1 USDC = 1 USD

      // Calculate current LTV
      const currentLtvPercent = currentCollateralValueUsd > 0
        ? (currentLoanValueUsd / currentCollateralValueUsd) * 100
        : 0;

      // Update current LTV in database
      await this.loanService.updateCurrentLtv(loan.id, currentLtvPercent);

      // Check liquidation condition
      const isUnderwater = currentLoanValueUsd > currentCollateralValueUsd * (maxLtvPercent / 100);

      if (isUnderwater) {
        this.logger.warn(`Loan ${loan.id} is underwater - LTV ${currentLtvPercent.toFixed(2)}%`, {
          collateralValue: currentCollateralValueUsd,
          loanValue: currentLoanValueUsd,
          maxLtv: maxLtvPercent,
        });

        // Trigger liquidation
        await this.triggerLiquidation(loan, currentLtvPercent, currentCollateralValueUsd, currentLoanValueUsd);
      } else {
        this.logger.debug(`Loan ${loan.id} healthy - LTV ${currentLtvPercent.toFixed(2)}%`);
      }
    } catch (error) {
      this.logger.error(`Error checking loan ${loan.id}`, error);
    }
  }

  /**
   * Triggers liquidation for a loan
   */
  private async triggerLiquidation(
    loan: any,
    triggerLtvPercent: number,
    collateralValueUsd: number,
    loanValueUsd: number
  ): Promise<void> {
    try {
      this.logger.info(`Triggering liquidation for loan ${loan.id}`, {
        ltvPercent: triggerLtvPercent,
        collateralValue: collateralValueUsd,
        loanValue: loanValueUsd,
      });

      // Record liquidation event in database
      const liquidationEventResult = await this.db.query(
        `INSERT INTO liquidation_events (
          loan_id, triggered_at, trigger_ltv_percent, current_collateral_value_usd,
          current_loan_value_usd, status, liquidation_address
        ) VALUES ($1, NOW(), $2, $3, $4, $5, $6)
        RETURNING id`,
        [
          loan.id,
          triggerLtvPercent,
          collateralValueUsd,
          loanValueUsd,
          'initiated',
          loan.liquidation_address || 'TBD', // TODO: Configure liquidation address
        ]
      );

      const liquidationEventId = liquidationEventResult.rows[0].id;

      // Initiate liquidation flow with auditor
      await this.liquidationOrchestrator.initiateLiquidation(
        loan.id,
        liquidationEventId,
        loan.collateral_utxo,
        loan.vault_id
      );
    } catch (error) {
      this.logger.error(`Failed to trigger liquidation for loan ${loan.id}`, error);
    }
  }
}
