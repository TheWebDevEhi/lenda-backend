/**
 * Repayment Listener Service
 * Monitors Arbitrum for USDC transfers to repayment address and triggers collateral release
 */

import { Logger } from '../utils/logger';
import { DatabaseManager } from '../database/connection';
import { LoanService } from './loan';
import { ArbitrumUsdcService, TransferEvent } from './arbitrum-usdc';

export interface RepaymentListenerConfig {
  repaymentAddress: string;
  startBlock?: number;
  pollIntervalMs: number;
}

export class RepaymentListener {
  private logger: Logger;
  private db: DatabaseManager;
  private loanService: LoanService;
  private arbitrumUsdc: ArbitrumUsdcService;
  private config: RepaymentListenerConfig;
  private isRunning: boolean = false;
  private lastProcessedBlock: number = 0;

  constructor(config: RepaymentListenerConfig) {
    this.logger = new Logger('RepaymentListener');
    this.db = DatabaseManager.getInstance();
    this.loanService = new LoanService();
    this.arbitrumUsdc = new ArbitrumUsdcService();
    this.config = config;
    this.lastProcessedBlock = config.startBlock || 0;
  }

  /**
   * Starts the repayment listener
   */
  public async start(): Promise<void> {
    if (this.isRunning) {
      this.logger.warn('Repayment listener already running');
      return;
    }

    this.isRunning = true;
    this.logger.info('Starting repayment listener', {
      repaymentAddress: this.config.repaymentAddress,
    });

    // Subscribe to events
    try {
      await this.arbitrumUsdc.listenForRepayments(
        this.config.repaymentAddress,
        (event) => this.handleRepaymentEvent(event)
      );
    } catch (error) {
      this.logger.error('Failed to set up event listener', error);
      // Fall back to polling
      this.startPolling();
    }
  }

  /**
   * Stops the repayment listener
   */
  public stop(): void {
    this.isRunning = false;
    this.logger.info('Repayment listener stopped');
  }

  /**
   * Handles a repayment event detected on Arbitrum
   */
  private async handleRepaymentEvent(event: TransferEvent): Promise<void> {
    try {
      this.logger.info(`Processing repayment event`, {
        from: event.from,
        amount: event.amount,
        txHash: event.txHash,
      });

      // Find matching loans
      const loans = await this.db.query(
        `SELECT id, user_id, loan_amount, arbitrum_wallet
         FROM loans
         WHERE arbitrum_wallet = $1 AND status = 'active'
         ORDER BY created_at DESC`,
        [event.from]
      );

      if (loans.rows.length === 0) {
        this.logger.warn(`No active loan found for ${event.from}`);
        return;
      }

      // Process each potential matching loan
      for (const loanRow of loans.rows) {
        const loanAmount = BigInt(loanRow.loan_amount);

        // Check if repayment amount matches loan amount
        if (event.amount === loanAmount) {
          this.logger.info(`Matching repayment found for loan ${loanRow.id}`, {
            amount: event.amount,
            txHash: event.txHash,
          });

          // Verify transaction is confirmed
          const isConfirmed = await this.arbitrumUsdc.isTransactionConfirmed(event.txHash);
          if (!isConfirmed) {
            this.logger.warn(`Transaction not yet confirmed: ${event.txHash}`);
            return;
          }

          // Mark loan as repaid
          await this.loanService.markAsRepaid(loanRow.id);

          // Emit event for collateral release flow
          this.logger.info(`Loan repayment confirmed and processed: ${loanRow.id}`);
          
          // Collateral release would be triggered here
          break;
        }
      }
    } catch (error) {
      this.logger.error('Error handling repayment event', error);
    }
  }

  /**
   * Fallback polling mechanism for repayments
   */
  private startPolling(): void {
    this.logger.info('Starting repayment listener polling fallback');

    const pollInterval = setInterval(async () => {
      if (!this.isRunning) {
        clearInterval(pollInterval);
        return;
      }

      try {
        await this.pollForRepayments();
      } catch (error) {
        this.logger.error('Error in repayment polling', error);
      }
    }, this.config.pollIntervalMs);
  }

  /**
   * Polls for recent repayments
   */
  private async pollForRepayments(): Promise<void> {
    try {
      // Get current block number
      const currentBlock = await (
        await (this.arbitrumUsdc as any).provider.getBlockNumber?.()
      );

      if (!currentBlock || currentBlock <= this.lastProcessedBlock) {
        return;
      }

      // Query past transfers
      const transfers = await this.arbitrumUsdc.getPastTransfers(
        this.config.repaymentAddress,
        this.lastProcessedBlock + 1,
        currentBlock
      );

      for (const transfer of transfers) {
        await this.handleRepaymentEvent(transfer);
      }

      this.lastProcessedBlock = currentBlock;
    } catch (error) {
      this.logger.error('Polling for repayments failed', error);
    }
  }
}
