/**
 * Deposit Watcher
 * Polls Blockstream testnet API (fallback) or provider to check tx confirmations
 */

import fetch from 'node-fetch';
import { Logger } from '../utils/logger';
import { validateTxid } from '../utils/bitcoin';

const logger = new Logger('DepositWatcher');

const BLOCKSTREAM_TESTNET = 'https://blockstream.info/testnet/api';
const BLOCKSTREAM_MAINNET = 'https://blockstream.info/api';

export async function getTxConfirmations(txid: string): Promise<number | null> {
  if (!validateTxid(txid)) return null;

  try {
    // Try testnet endpoint first
    let resp = await fetch(`${BLOCKSTREAM_TESTNET}/tx/${txid}/status`);
    if (!resp.ok) {
      resp = await fetch(`${BLOCKSTREAM_MAINNET}/tx/${txid}/status`);
    }

    if (!resp.ok) {
      logger.warn('Failed to fetch tx status from blockstream', { txid, status: resp.status });
      return null;
    }

    const data = await resp.json();
    // Blockstream returns { confirmed: bool, block_height?: number }
    if (data.confirmed && data.block_height) {
      // Fetch current block height
      const hResp = await fetch(`${BLOCKSTREAM_TESTNET}/blocks/tip/height`);
      if (!hResp.ok) return 0;
      const tipHeightTxt = await hResp.text();
      const tipHeight = parseInt(tipHeightTxt, 10);
      return Math.max(0, tipHeight - data.block_height + 1);
    }

    return 0;
  } catch (error: any) {
    logger.error('getTxConfirmations error', error);
    return null;
  }
}

export async function getUtxosForAddress(address: string): Promise<any[] | null> {
  try {
    const resp = await fetch(`${BLOCKSTREAM_TESTNET}/address/${address}/utxo`);
    if (!resp.ok) {
      logger.warn('Failed to fetch UTXOs', { address, status: resp.status });
      return null;
    }
    const data = await resp.json();
    return data;
  } catch (error: any) {
    logger.error('getUtxosForAddress error', error);
    return null;
  }
}
