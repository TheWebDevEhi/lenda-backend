/**
 * Collateral Management Service
 * Handles UTXO tracking and BRC-20 balance verification
 */

import { PoolClient } from 'pg';
import { Logger } from '../utils/logger';
import { DatabaseManager } from '../database/connection';
import { Utxo, Brc20Inscription } from '../database/types';

export interface SpendData {
  txid: string;
  vout: number;
  amount: string;
  scriptPubKey: string;
}

export class CollateralService {
  private logger: Logger;
  private db: DatabaseManager;

  constructor() {
    this.logger = new Logger('CollateralService');
    this.db = DatabaseManager.getInstance();
  }

  /**
   * Records a new UTXO (unspent transaction output) for a vault
   */
  public async recordUtxo(
    vaultId: string,
    txid: string,
    vout: number,
    amount: string,
    scriptPubKey: string
  ): Promise<Utxo> {
    this.logger.debug(`Recording UTXO for vault ${vaultId}`, {
      txid,
      vout,
      amount,
    });

    const result = await this.db.query(
      `INSERT INTO utxos (vault_id, txid, vout, amount, is_spent, script_pub_key)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, vault_id, txid, vout, amount, is_spent, script_pub_key, created_at, spent_at, spent_in_txid`,
      [vaultId, txid, vout, amount, false, scriptPubKey]
    );

    const row = result.rows[0];
    return {
      id: row.id,
      vaultId: row.vault_id,
      txid: row.txid,
      vout: row.vout,
      amount: row.amount,
      isSpent: row.is_spent,
      scriptPubKey: row.script_pub_key,
      createdAt: row.created_at,
      spentAt: row.spent_at,
      spentInTxid: row.spent_in_txid,
    } as Utxo;
  }

  /**
   * Marks a UTXO as spent (prevents double-spending)
   */
  public async markUtxoAsSpent(
    utxoId: string,
    spendingTxid: string
  ): Promise<void> {
    this.logger.debug(`Marking UTXO ${utxoId} as spent`, { spendingTxid });

    await this.db.query(
      `UPDATE utxos SET is_spent = $1, spent_at = NOW(), spent_in_txid = $2
       WHERE id = $3`,
      [true, spendingTxid, utxoId]
    );

    // Also record in spent UTXO registry for replay attack prevention
    const utxo = await this.getUtxo(utxoId);
    if (utxo) {
      await this.recordSpentUtxo(utxo.txid, utxo.vout, spendingTxid);
    }
  }

  /**
   * Retrieves a UTXO by ID
   */
  public async getUtxo(utxoId: string): Promise<Utxo | null> {
    const result = await this.db.query(
      `SELECT id, vault_id, txid, vout, amount, is_spent, script_pub_key, created_at, spent_at, spent_in_txid
       FROM utxos WHERE id = $1`,
      [utxoId]
    );

    if (result.rows.length === 0) return null;

    const row = result.rows[0];
    return {
      id: row.id,
      vaultId: row.vault_id,
      txid: row.txid,
      vout: row.vout,
      amount: row.amount,
      isSpent: row.is_spent,
      scriptPubKey: row.script_pub_key,
      createdAt: row.created_at,
      spentAt: row.spent_at,
      spentInTxid: row.spent_in_txid,
    } as Utxo;
  }

  /**
   * Gets unspent UTXOs for a vault
   */
  public async getVaultUtxos(vaultId: string, onlyUnspent: boolean = true): Promise<Utxo[]> {
    let query = `SELECT id, vault_id, txid, vout, amount, is_spent, script_pub_key, created_at, spent_at, spent_in_txid
                 FROM utxos WHERE vault_id = $1`;

    if (onlyUnspent) {
      query += ` AND is_spent = false`;
    }

    const result = await this.db.query(query, [vaultId]);

    return result.rows.map((row) => ({
      id: row.id,
      vaultId: row.vault_id,
      txid: row.txid,
      vout: row.vout,
      amount: row.amount,
      isSpent: row.is_spent,
      scriptPubKey: row.script_pub_key,
      createdAt: row.created_at,
      spentAt: row.spent_at,
      spentInTxid: row.spent_in_txid,
    })) as Utxo[];
  }

  /**
   * Records a BRC-20 inscription on a UTXO
   */
  public async recordBrc20Inscription(
    utxoId: string,
    inscriptionId: string,
    tokenTicker: string,
    tokenAmount: string,
    tokenDecimals: number
  ): Promise<Brc20Inscription> {
    this.logger.debug(`Recording BRC-20 inscription for UTXO ${utxoId}`, {
      inscriptionId,
      tokenTicker,
      tokenAmount,
    });

    const result = await this.db.query(
      `INSERT INTO brc20_inscriptions (utxo_id, inscription_id, token_ticker, token_amount, token_decimals)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, utxo_id, inscription_id, token_ticker, token_amount, token_decimals, created_at`,
      [utxoId, inscriptionId, tokenTicker, tokenAmount, tokenDecimals]
    );

    const row = result.rows[0];
    return {
      id: row.id,
      utxoId: row.utxo_id,
      inscriptionId: row.inscription_id,
      tokenTicker: row.token_ticker,
      tokenAmount: row.token_amount,
      tokenDecimals: row.token_decimals,
      createdAt: row.created_at,
    } as Brc20Inscription;
  }

  /**
   * Gets BRC-20 inscriptions on a UTXO
   */
  public async getUtxoBrc20(utxoId: string): Promise<Brc20Inscription[]> {
    const result = await this.db.query(
      `SELECT id, utxo_id, inscription_id, token_ticker, token_amount, token_decimals, created_at
       FROM brc20_inscriptions WHERE utxo_id = $1`,
      [utxoId]
    );

    return result.rows.map((row) => ({
      id: row.id,
      utxoId: row.utxo_id,
      inscriptionId: row.inscription_id,
      tokenTicker: row.token_ticker,
      tokenAmount: row.token_amount,
      tokenDecimals: row.token_decimals,
      createdAt: row.created_at,
    })) as Brc20Inscription[];
  }

  /**
   * Checks if a UTXO has already been spent (replay attack prevention)
   */
  public async isUtxoSpent(txid: string, vout: number): Promise<boolean> {
    const result = await this.db.query(
      `SELECT id FROM spent_utxo_registry WHERE txid = $1 AND vout = $2`,
      [txid, vout]
    );

    return result.rows.length > 0;
  }

  /**
   * Records a spent UTXO in the replay attack prevention registry
   */
  private async recordSpentUtxo(txid: string, vout: number, spendingTxid: string): Promise<void> {
    try {
      await this.db.query(
        `INSERT INTO spent_utxo_registry (txid, vout, spending_txid, spent_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (txid, vout) DO UPDATE SET spending_txid = $3, spent_at = NOW()`,
        [txid, vout, spendingTxid]
      );
    } catch (error) {
      this.logger.warn(`Failed to record spent UTXO in registry`, error);
    }
  }

  /**
   * Gets the total unspent balance for a vault
   */
  public async getVaultBalance(vaultId: string): Promise<bigint> {
    const utxos = await this.getVaultUtxos(vaultId, true);
    return utxos.reduce((total, utxo) => total + BigInt(utxo.amount), BigInt(0));
  }
}
