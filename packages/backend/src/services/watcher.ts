/**
 * Bitcoin Watcher Service
 * Monitors the Bitcoin network for incoming deposits to vault addresses
 */

import { Logger } from '../utils/logger';
import { DatabaseManager } from '../database/connection';
import { CollateralService } from './collateral';
import { LoanService } from './loan';

export interface WatcherConfig {
  rpcUrl: string;
  pollIntervalMs: number;
  minConfirmations: number;
}

export class BitcoinWatcher {
  private logger: Logger;
  private db: DatabaseManager;
  private collateralService: CollateralService;
  private loanService: LoanService;
  private config: WatcherConfig;
  private isRunning: boolean = false;

  constructor(config: WatcherConfig) {
    this.logger = new Logger('BitcoinWatcher');
    this.db = DatabaseManager.getInstance();
    this.collateralService = new CollateralService();
    this.loanService = new LoanService();
    this.config = config;
  }

  /**
   * Starts the Bitcoin watcher service
   * Monitors all active vault addresses for incoming UTXOs
   */
  public async start(): Promise<void> {
    if (this.isRunning) {
      this.logger.warn('Bitcoin watcher is already running');
      return;
    }

    this.isRunning = true;
    this.logger.info('Starting Bitcoin watcher service', {
      pollInterval: this.config.pollIntervalMs,
      minConfirmations: this.config.minConfirmations,
    });

    // Start polling loop
    this.pollLoop();
  }

  /**
   * Stops the Bitcoin watcher service
   */
  public stop(): void {
    this.isRunning = false;
    this.logger.info('Bitcoin watcher stopped');
  }

  /**
   * Main polling loop for monitoring vaults
   */
  private async pollLoop(): Promise<void> {
    while (this.isRunning) {
      try {
        await this.checkVaults();
      } catch (error) {
        this.logger.error('Error in watcher poll loop', error);
      }

      // Wait before next poll
      await this.sleep(this.config.pollIntervalMs);
    }
  }

  /**
   * Checks all active vaults for new UTXOs
   */
  private async checkVaults(): Promise<void> {
    try {
      // Query all active vaults
      const result = await this.db.query(
        `SELECT id, vault_address FROM vaults ORDER BY created_at DESC`
      );

      for (const row of result.rows) {
        try {
          await this.checkVaultAddress(row.id, row.vault_address);
        } catch (error) {
          this.logger.error(`Error checking vault ${row.id}`, error);
        }
      }
    } catch (error) {
      this.logger.error('Error fetching vaults for monitoring', error);
    }
  }

  /**
   * Checks a specific vault address for incoming UTXOs
   */
  private async checkVaultAddress(vaultId: string, vaultAddress: string): Promise<void> {
    try {
      // Fetch UTXOs for this address from Midl RPC
      const utxos = await this.fetchUtxosFromNetwork(vaultAddress);

      // Check each UTXO
      for (const utxo of utxos) {
        // Check if we already know about this UTXO
        const existingUtxo = await this.db.query(
          `SELECT id FROM utxos WHERE txid = $1 AND vout = $2`,
          [utxo.txid, utxo.vout]
        );

        if (existingUtxo.rows.length === 0) {
          // New UTXO detected!
          this.logger.info(`New UTXO detected for vault ${vaultAddress}`, {
            txid: utxo.txid,
            vout: utxo.vout,
            amount: utxo.amount,
            confirmations: utxo.confirmations,
          });

          // Record the UTXO
          await this.collateralService.recordUtxo(
            vaultId,
            utxo.txid,
            utxo.vout,
            utxo.amount,
            utxo.scriptPubKey
          );
        } else {
          // Update confirmation count for existing UTXO
          if (utxo.confirmations > 0) {
            await this.db.query(
              `UPDATE utxos SET updated_at = NOW() WHERE txid = $1 AND vout = $2`,
              [utxo.txid, utxo.vout]
            );

            // Check associated loans and update confirmation count
            this.updateLoanConfirmations(vaultId, utxo.txid, utxo.vout, utxo.confirmations);
          }
        }
      }
    } catch (error) {
      this.logger.error(`Error checking vault address ${vaultAddress}`, error);
    }
  }

  /**
   * Updates loan confirmation count based on UTXO confirmations
   */
  private async updateLoanConfirmations(
    vaultId: string,
    txid: string,
    vout: number,
    confirmations: number
  ): Promise<void> {
    try {
      const utxoRef = `${txid}:${vout}`;
      const result = await this.db.query(
        `SELECT id FROM loans WHERE vault_id = $1 AND collateral_utxo = $2`,
        [vaultId, utxoRef]
      );

      for (const row of result.rows) {
        await this.loanService.updateConfirmations(row.id, confirmations);
      }
    } catch (error) {
      this.logger.error('Error updating loan confirmations', error);
    }
  }

  /**
   * Fetches UTXOs for an address from the Bitcoin network (via Midl RPC)
   * This is a placeholder that should call actual Midl API
   */
  private async fetchUtxosFromNetwork(address: string): Promise<any[]> {
    try {
      // TODO: Implement actual Midl RPC call to fetch UTXOs
      // For now, return empty array
      // Example implementation would use:
      // - bitcoin.rpc.call('scantxoutset', ['start', `addr(${address})`])
      // - Or Midl's indexer API for better performance
      
      return [];
    } catch (error) {
      this.logger.error(`Failed to fetch UTXOs for address ${address}`, error);
      return [];
    }
  }

  /**
   * Helper: sleep for specified milliseconds
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
