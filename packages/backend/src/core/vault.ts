/**
 * Vault Management Service
 * Handles 2-of-3 multisig vault creation and management
 */

import { PoolClient } from 'pg';
import * as bitcoin from 'bitcoinjs-lib';
import { Logger } from '../utils/logger';
import { Vault, UserAccount } from '../database/types';
import { DatabaseManager } from '../database/connection';

export class VaultService {
  private logger: Logger;
  private db: DatabaseManager;

  constructor() {
    this.logger = new Logger('VaultService');
    this.db = DatabaseManager.getInstance();
  }

  /**
   * Creates a new 2-of-3 multisig vault for a user
   * Requires: User's public key (Key A), Platform key (Key B), Auditor key (Key C)
   */
  public async createVault(
    userId: string,
    publicKeyA: string,
    publicKeyB: string,
    publicKeyC: string,
    options?: { useMidl?: boolean; midlSource?: string }
  ): Promise<Vault> {
    this.logger.debug(`Creating vault for user ${userId}`);

    // Validate public key formats (33-byte compressed keys)
    for (const key of [publicKeyA, publicKeyB, publicKeyC]) {
      if (!/^[0-9a-fA-F]{66}$/.test(key)) {
        throw new Error(`Invalid public key format: ${key}`);
      }
    }

    try {
      const vault = await this.db.transaction(async (client) => {
        // Optionally use Midl to create a Bitcoin contract-backed vault
        let vaultAddress: string;
        let witnessScript = '';
        let redeemScript = '';

        if (options?.useMidl && options.midlSource) {
          // Store the midl source as the witness script placeholder
          vaultAddress = options.midlSource; // temporarily store source; real address resolved by MidlService/deploy
          witnessScript = options.midlSource;
          redeemScript = options.midlSource;
        } else {
          // Create the 2-of-3 multisig address
          const built = this.buildMultisigVault([publicKeyA, publicKeyB, publicKeyC]);
          vaultAddress = built.vaultAddress;
          witnessScript = built.witnessScript;
          redeemScript = built.redeemScript;
        }

        // Insert vault record
        const result = await client.query(
          `INSERT INTO vaults (
            user_id, vault_address, public_key_a, public_key_b, public_key_c,
            witness_script, redeem_script
          ) VALUES ($1, $2, $3, $4, $5, $6, $7)
          RETURNING id, user_id, vault_address, public_key_a, public_key_b, public_key_c,
                    witness_script, redeem_script, created_at, updated_at`,
          [userId, vaultAddress, publicKeyA, publicKeyB, publicKeyC, witnessScript, redeemScript]
        );

        const row = result.rows[0];
        return {
          id: row.id,
          userId: row.user_id,
          vaultAddress: row.vault_address,
          publicKeyA: row.public_key_a,
          publicKeyB: row.public_key_b,
          publicKeyC: row.public_key_c,
          witnessScript: row.witness_script,
          redeemScript: row.redeem_script,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        } as Vault;
      });

      this.logger.info(`Vault created successfully for user ${userId}`, {
        vaultAddress: vault.vaultAddress,
        vaultId: vault.id,
      });

      return vault;
    } catch (error) {
      this.logger.error(`Failed to create vault for user ${userId}`, error);
      throw error;
    }
  }

  /**
   * Retrieves a vault by ID
   */
  public async getVault(vaultId: string): Promise<Vault | null> {
    const result = await this.db.query(
      `SELECT id, user_id, vault_address, public_key_a, public_key_b, public_key_c,
              witness_script, redeem_script, created_at, updated_at
       FROM vaults WHERE id = $1`,
      [vaultId]
    );

    if (result.rows.length === 0) return null;

    const row = result.rows[0];
    return {
      id: row.id,
      userId: row.user_id,
      vaultAddress: row.vault_address,
      publicKeyA: row.public_key_a,
      publicKeyB: row.public_key_b,
      publicKeyC: row.public_key_c,
      witnessScript: row.witness_script,
      redeemScript: row.redeem_script,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    } as Vault;
  }

  /**
   * Retrieves vault by vault address
   */
  public async getVaultByAddress(address: string): Promise<Vault | null> {
    const result = await this.db.query(
      `SELECT id, user_id, vault_address, public_key_a, public_key_b, public_key_c,
              witness_script, redeem_script, created_at, updated_at
       FROM vaults WHERE vault_address = $1`,
      [address]
    );

    if (result.rows.length === 0) return null;

    const row = result.rows[0];
    return {
      id: row.id,
      userId: row.user_id,
      vaultAddress: row.vault_address,
      publicKeyA: row.public_key_a,
      publicKeyB: row.public_key_b,
      publicKeyC: row.public_key_c,
      witnessScript: row.witness_script,
      redeemScript: row.redeem_script,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    } as Vault;
  }

  /**
   * Gets all vaults for a user
   */
  public async getUserVaults(userId: string): Promise<Vault[]> {
    const result = await this.db.query(
      `SELECT id, user_id, vault_address, public_key_a, public_key_b, public_key_c,
              witness_script, redeem_script, created_at, updated_at
       FROM vaults WHERE user_id = $1`,
      [userId]
    );

    return result.rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      vaultAddress: row.vault_address,
      publicKeyA: row.public_key_a,
      publicKeyB: row.public_key_b,
      publicKeyC: row.public_key_c,
      witnessScript: row.witness_script,
      redeemScript: row.redeem_script,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })) as Vault[];
  }

  /**
   * Builds a 2-of-3 multisig P2WSH address
   * Returns the vault address, witness script, and redeem script (hex-encoded)
   */
  private buildMultisigVault(
    publicKeys: string[]
  ): { vaultAddress: string; witnessScript: string; redeemScript: string } {
    if (publicKeys.length !== 3) {
      throw new Error('Exactly 3 public keys required for 2-of-3 multisig');
    }

    // Convert hex strings to buffers
    const keyBuffers = publicKeys.map((pk) => Buffer.from(pk, 'hex'));

    // Create the witness script (OP_2 <pubkey1> <pubkey2> <pubkey3> OP_3 OP_CHECKMULTISIG)
    const witnessScript = bitcoin.script.compile([
      bitcoin.opcodes.OP_2,
      keyBuffers[0],
      keyBuffers[1],
      keyBuffers[2],
      bitcoin.opcodes.OP_3,
      bitcoin.opcodes.OP_CHECKMULTISIG,
    ]);

    // Create P2WSH (Pay-to-Witness-Script-Hash) address
    const witnessHash = bitcoin.crypto.hash160(witnessScript);
    const scriptPubKey = bitcoin.script.compile([
      bitcoin.opcodes.OP_0,
      witnessHash,
    ]);

    // Generate address (assumes Bitcoin mainnet or testnet - use correct network)
    const address = bitcoin.address.fromOutputScript(scriptPubKey);

    return {
      vaultAddress: address,
      witnessScript: witnessScript.toString('hex'),
      redeemScript: scriptPubKey.toString('hex'),
    };
  }
}
