/**
 * Bitcoin Utilities Tests
 */

import {
  formatUtxoRef,
  parseUtxoRef,
  validateBitcoinAddress,
  validatePublicKey,
  validateTxid,
  satoshisToBtc,
  btcToSatoshis,
} from '../../src/utils/bitcoin';

describe('Bitcoin Utilities', () => {
  describe('UTXO Reference Formatting', () => {
    it('should format UTXO reference correctly', () => {
      const txid = 'abc123def456abc123def456abc123def456abc123def456abc123def456abc1';
      const vout = 0;

      const ref = formatUtxoRef(txid, vout);
      expect(ref).toBe(`${txid}:${vout}`);
    });

    it('should parse UTXO reference correctly', () => {
      const txid = 'abc123def456abc123def456abc123def456abc123def456abc123def456abc1';
      const vout = 1;
      const ref = `${txid}:${vout}`;

      const parsed = parseUtxoRef(ref);
      expect(parsed.txid).toBe(txid);
      expect(parsed.vout).toBe(vout);
    });
  });

  describe('Public Key Validation', () => {
    it('should validate 33-byte compressed public key', () => {
      // Valid 33-byte compressed key (66 hex characters)
      const validKey = '02' + 'a'.repeat(64);
      expect(validatePublicKey(validKey)).toBe(true);
    });

    it('should validate 65-byte uncompressed public key', () => {
      // Valid 65-byte uncompressed key (130 hex characters)
      const validKey = '04' + 'a'.repeat(128);
      expect(validatePublicKey(validKey)).toBe(true);
    });

    it('should reject invalid length public keys', () => {
      expect(validatePublicKey('0202a')).toBe(false);
    });
  });

  describe('Transaction ID Validation', () => {
    it('should validate correct txid format', () => {
      const validTxid = 'abc123def456abc123def456abc123def456abc123def456abc123def456abc1';
      expect(validateTxid(validTxid)).toBe(true);
    });

    it('should reject invalid txid format', () => {
      expect(validateTxid('invalid')).toBe(false);
      expect(validateTxid('abc123def456abc123def456abc123def456abc123def456abc123def456abc1g')).toBe(false);
    });
  });

  describe('Bitcoin Unit Conversion', () => {
    it('should convert satoshis to BTC correctly', () => {
      expect(satoshisToBtc('100000000')).toBe(1);
      expect(satoshisToBtc('50000000')).toBe(0.5);
      expect(satoshisToBtc(10000)).toBe(0.0001);
    });

    it('should convert BTC to satoshis correctly', () => {
      expect(btcToSatoshis(1)).toBe(BigInt(100000000));
      expect(btcToSatoshis(0.5)).toBe(BigInt(50000000));
      expect(btcToSatoshis(0.0001)).toBe(BigInt(10000));
    });
  });
});
