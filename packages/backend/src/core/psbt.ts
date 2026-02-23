/**
 * PSBT Builder Service
 * Handles PSBT (Partially Signed Bitcoin Transaction) creation and signing
 */

import * as bitcoin from 'bitcoinjs-lib';
import { Logger } from '../utils/logger';
import { DatabaseManager } from '../database/connection';
import { parseUtxoRef } from '../utils/bitcoin';

export interface PsbtBuildRequest {
  // Input UTXO
  inputTxid: string;
  inputVout: number;
  inputAmount: bigint;
  
  // Outputs
  outputs: Array<{
    address: string;
    amount: bigint;
  }>;

  // Vault information
  witnessScript: string;
  redeemScript: string;

  // Fee (in satoshis)
  fee?: bigint;
}

export class PsbtBuilder {
  private logger: Logger;
  private db: DatabaseManager;
  private network: bitcoin.Network;

  constructor(network: bitcoin.Network = bitcoin.networks.testnet) {
    this.logger = new Logger('PsbtBuilder');
    this.db = DatabaseManager.getInstance();
    this.network = network;
  }

  /**
   * Builds an unsigned PSBT
   * This PSBT will be partially signed by the platform (Key B) first,
   * then sent to the user for co-signing (Key A)
   */
  public buildPsbt(request: PsbtBuildRequest): string {
    this.logger.debug('Building PSBT', {
      inputTxid: request.inputTxid,
      outputCount: request.outputs.length,
    });

    try {
      // Create PSBT builder
      const psbt = new bitcoin.Psbt({ network: this.network });

      // Add input
      const witnessScript = Buffer.from(request.witnessScript, 'hex');
      const redeemScript = Buffer.from(request.redeemScript, 'hex');

      psbt.addInput({
        hash: request.inputTxid,
        index: request.inputVout,
        witnessScript,
        redeemScript,
      });

      // Add outputs
      for (const output of request.outputs) {
        psbt.addOutput({
          address: output.address,
          value: Number(output.amount),
        });
      }

      // Finalize with SIGHASH_ALL for all inputs
      // This enforces that each signature commits to exact inputs and outputs
      for (let i = 0; i < psbt.inputCount; i++) {
        psbt.setInputType(i, 'p2wsH');
        // Set SIGHASH_ALL as the hash type
        psbt.setSighashType(1, i); // 1 = SIGHASH_ALL
      }

      const psbtHex = psbt.toHex();
      this.logger.debug('PSBT built successfully', { psbtHex: psbtHex.substring(0, 50) });

      return psbtHex;
    } catch (error) {
      this.logger.error('Failed to build PSBT', error);
      throw error;
    }
  }

  /**
   * Validates a PSBT structure
   */
  public validatePsbt(psbtHex: string): boolean {
    try {
      const psbt = bitcoin.Psbt.fromHex(psbtHex);
      return psbt.inputCount > 0 && psbt.outputCount > 0;
    } catch (error) {
      this.logger.error('Invalid PSBT', error);
      return false;
    }
  }

  /**
   * Checks if a PSBT can be finalized (all required signatures present)
   */
  public canFinalizePsbt(psbtHex: string): boolean {
    try {
      const psbt = bitcoin.Psbt.fromHex(psbtHex);
      
      // For 2-of-3 multisig, we need at least 2 signatures per input
      for (let i = 0; i < psbt.inputCount; i++) {
        const input = psbt.data.inputs[i];
        const sigCount = input.partialSig?.length || 0;
        if (sigCount < 2) {
          return false;
        }
      }
      
      return true;
    } catch (error) {
      this.logger.error('Error checking PSBT finalization', error);
      return false;
    }
  }

  /**
   * Finalizes a PSBT (converts to fully signed transaction)
   */
  public finalizePsbt(psbtHex: string): string {
    try {
      const psbt = bitcoin.Psbt.fromHex(psbtHex);
      
      // Finalize all inputs
      for (let i = 0; i < psbt.inputCount; i++) {
        try {
          psbt.finalizeInput(i);
        } catch (error) {
          // If finalization fails on an input, it might need more signatures
          this.logger.warn(`Could not finalize input ${i}`, error);
        }
      }

      const txHex = psbt.extractTransaction().toHex();
      this.logger.debug('PSBT finalized successfully', { txHex: txHex.substring(0, 50) });

      return txHex;
    } catch (error) {
      this.logger.error('Failed to finalize PSBT', error);
      throw error;
    }
  }

  /**
   * Estimates transaction fee based on size
   * Fee rate is in satoshis per byte
   */
  public estimateFee(inputCount: number, outputCount: number, feeRatePerByte: bigint = BigInt(5)): bigint {
    // Rough estimate: ~148 bytes per input + ~34 bytes per output + 10 bytes overhead
    const estimatedSize = inputCount * 148 + outputCount * 34 + 10;
    const fee = BigInt(estimatedSize) * feeRatePerByte;
    return fee;
  }
}
