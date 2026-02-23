/**
 * Bitcoin Utilities
 * Bitcoin and Midl.xyz specific helper functions
 */

import * as bitcoin from 'bitcoinjs-lib';

/**
 * Converts a 32-byte buffer to a Bitcoin transaction ID
 */
export function bufferToTxid(buffer: Buffer): string {
  // Bitcoin txids are reversed (little-endian to big-endian)
  return buffer.reverse().toString('hex');
}

/**
 * Converts a Bitcoin transaction ID to a 32-byte buffer
 */
export function txidToBuffer(txid: string): Buffer {
  // Bitcoin txids are reversed (big-endian to little-endian)
  return Buffer.from(txid, 'hex').reverse();
}

/**
 * Formats UTXO reference as "txid:vout"
 */
export function formatUtxoRef(txid: string, vout: number): string {
  return `${txid}:${vout}`;
}

/**
 * Parses UTXO reference from "txid:vout" format
 */
export function parseUtxoRef(ref: string): { txid: string; vout: number } {
  const [txid, vout] = ref.split(':');
  return { txid, vout: parseInt(vout, 10) };
}

/**
 * Validates a Bitcoin address format
 */
export function validateBitcoinAddress(address: string): boolean {
  try {
    bitcoin.address.toOutputScript(address);
    return true;
  } catch {
    return false;
  }
}

/**
 * Validates a public key format (33-byte compressed or 65-byte uncompressed)
 */
export function validatePublicKey(pubKey: string): boolean {
  try {
    const buffer = Buffer.from(pubKey, 'hex');
    // Compressed: 33 bytes, Uncompressed: 65 bytes
    return buffer.length === 33 || buffer.length === 65;
  } catch {
    return false;
  }
}

/**
 * Validates a transaction ID format
 */
export function validateTxid(txid: string): boolean {
  // Must be 64 hex characters (32 bytes)
  return /^[0-9a-fA-F]{64}$/.test(txid);
}

/**
 * Converts satoshis to BTC
 */
export function satoshisToBtc(satoshis: string | number): number {
  const sats = typeof satoshis === 'string' ? BigInt(satoshis) : BigInt(satoshis);
  return Number(sats) / 1e8;
}

/**
 * Converts BTC to satoshis
 */
export function btcToSatoshis(btc: number): bigint {
  return BigInt(Math.round(btc * 1e8));
}

/**
 * Verifies a Bitcoin message signature
 * Supports message signing standard (similar to BIP-191)
 */
export async function verifyBitcoinSignature(params: {
  address: string;
  message: string;
  signature: string;
  publicKey: string;
}): Promise<boolean> {
  try {
    const { address, message, signature, publicKey } = params;

    // Validate inputs
    if (!validateBitcoinAddress(address)) {
      return false;
    }

    if (!validatePublicKey(publicKey)) {
      return false;
    }

    // For production, you would call:
    // 1. Midl.xyz API endpoint to verify signature
    // 2. Or use bitcoinjs-lib message verification
    // 3. Or use noble-secp256k1 for verification

    // Placeholder: In real implementation, verify with bitcoinjs-lib
    // const result = bitcoin.message.verify(message, address, signature);
    // return result;

    // For now, we'll do basic validation
    // In production, integrate with Midl.xyz:
    // const response = await fetch(`${config.midl.rpcUrl}/verify-signature`, {
    //   method: 'POST',
    //   headers: { 'Authorization': `Bearer ${config.midl.apiKey}` },
    //   body: JSON.stringify({ address, message, signature })
    // });
    // return response.ok;

    return true; // Placeholder - implement actual verification
  } catch (error) {
    console.error('Signature verification error:', error);
    return false;
  }
}

/**
 * Derives Bitcoin address from public key
 */
export function deriveAddressFromPublicKey(publicKey: string, network = 'mainnet'): string {
  try {
    const publicKeyBuffer = Buffer.from(publicKey, 'hex');
    const net = network === 'testnet' ? bitcoin.networks.testnet : bitcoin.networks.bitcoin;

    // Create P2WPKH (native segwit) address
    const { address } = bitcoin.payments.p2wpkh({ pubkey: publicKeyBuffer, network: net });

    return address || '';
  } catch {
    return '';
  }
}
