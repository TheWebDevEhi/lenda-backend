/**
 * Liquidation Orchestrator
 * Coordinates with Auditor microservice for liquidation signing
 */

import fetch from 'node-fetch' as any;
import jwt from 'jsonwebtoken';
import { Logger } from '../utils/logger';
import { DatabaseManager } from '../database/connection';
import { getConfig } from '../utils/config';
import { VaultService } from '../core/vault';
import { PsbtBuilder } from '../core/psbt';

export interface AuditorSigningRequest {
  loanId: string;
  liquidationEventId: string;
  psbtHex: string;
  collateralUtxo: string;
  collateralValue: number;
}

export class LiquidationOrchestrator {
  private logger: Logger;
  private db: DatabaseManager;
  private vaultService: VaultService;
  private psbtBuilder: PsbtBuilder;
  private auditorUrl: string;
  private jwtSecret: string;

  constructor() {
    this.logger = new Logger('LiquidationOrchestrator');
    this.db = DatabaseManager.getInstance();
    this.vaultService = new VaultService();
    this.psbtBuilder = new PsbtBuilder();

    const config = getConfig();
    this.auditorUrl = config.auditor.apiUrl;
    this.jwtSecret = config.auditor.jwtSecret;
  }

  /**
   * Initiates liquidation by sending PSBT to Auditor for verification and signing
   */
  public async initiateLiquidation(
    loanId: string,
    liquidationEventId: string,
    collateralUtxo: string,
    vaultId: string
  ): Promise<void> {
    try {
      this.logger.info(`Initiating liquidation for loan ${loanId}`);

      // Get vault details
      const vault = await this.vaultService.getVault(vaultId);
      if (!vault) {
        throw new Error(`Vault not found: ${vaultId}`);
      }

      // Parse UTXO reference
      const [txid, voutStr] = collateralUtxo.split(':');
      const vout = parseInt(voutStr, 10);

      // TODO: Get UTXO amount and build PSBT
      // For now, this is a placeholder
      this.logger.debug(`Building liquidation PSBT for UTXO ${collateralUtxo}`);

      // Build PSBT for liquidation (collateral -> liquidation address)
      // This uses Key B + Key C (bypassing Key A)
      // const liquidationAddress = getConfig().arbitrum.repaymentWallet; // Use repayment wallet as temp
      // const psbtHex = this.psbtBuilder.buildPsbt({
      //   inputTxid: txid,
      //   inputVout: vout,
      //   inputAmount: BigInt(0), // TODO: Get actual amount
      //   outputs: [{
      //     address: liquidationAddress,
      //     amount: BigInt(0), // TODO: Calculate amount - fees
      //   }],
      //   witnessScript: vault.witnessScript,
      //   redeemScript: vault.redeemScript,
      //   fee: BigInt(5000), // TODO: Calculate proper fee
      // });

      // Sign with Key B (Platform key)
      // const platformSignedPsbt = this.signPsbtWithKeyB(psbtHex);

      // Send to Auditor for verification and signing
      // await this.sendToAuditorForSigning(loanId, liquidationEventId, psbtHex);

      this.logger.info(`Liquidation initiated for loan ${loanId}`);
    } catch (error) {
      this.logger.error(`Failed to initiate liquidation for loan ${loanId}`, error);

      // Update liquidation event status to failed
      await this.db.query(
        `UPDATE liquidation_events
         SET status = 'failed', error_message = $1
         WHERE id = $2`,
        [String(error), liquidationEventId]
      );
    }
  }

  /**
   * Sends PSBT to Auditor microservice for verification and signing
   */
  private async sendToAuditorForSigning(
    loanId: string,
    liquidationEventId: string,
    psbtHex: string
  ): Promise<void> {
    try {
      // Create JWT token for authentication
      const token = jwt.sign(
        {
          loanId,
          liquidationEventId,
          iat: Math.floor(Date.now() / 1000),
          exp: Math.floor(Date.now() / 1000) + 300, // 5 minute expiry
        },
        this.jwtSecret
      );

      const request: AuditorSigningRequest = {
        loanId,
        liquidationEventId,
        psbtHex,
        collateralUtxo: 'TBD', // TODO: Pass proper UTXO
        collateralValue: 0, // TODO: Pass proper value
      };

      // Send request to Auditor
      const response = await fetch(`${this.auditorUrl}/api/sign-liquidation`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(request),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Auditor request failed: ${response.status} ${error}`);
      }

      const result = await response.json() as any;

      // Update liquidation event with response
      await this.db.query(
        `UPDATE liquidation_events
         SET status = 'auditor_verification'
         WHERE id = $1`,
        [liquidationEventId]
      );

      this.logger.info(`Liquidation request sent to Auditor for loan ${loanId}`);
    } catch (error) {
      this.logger.error('Failed to send PSBT to Auditor', error);
      throw error;
    }
  }

  /**
   * Placeholder for signing PSBT with Key B (Platform key)
   * In production, this would use actual key management
   */
  private signPsbtWithKeyB(psbtHex: string): string {
    // TODO: Implement actual PSBT signing with Key B
    // This would use a secure key management system
    this.logger.debug('Signing PSBT with Key B (Platform)');
    return psbtHex; // Return unsigned for now
  }
}
