/**
 * API Validation Tests
 * Tests request body/query validation and validation patterns
 */

import { ValidationPatterns } from '../../src/api/validation';

describe('API Validation Patterns', () => {
  describe('UUID Pattern', () => {
    it('should match valid UUID v4', () => {
      const validUuids = [
        '550e8400-e29b-41d4-a716-446655440000',
        '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
        'f47ac10b-58cc-4372-a567-0e02b2c3d479',
        '00000000-0000-0000-0000-000000000000',
        'ffffffff-ffff-ffff-ffff-ffffffffffff',
      ];

      validUuids.forEach((uuid) => {
        expect(ValidationPatterns.UUID.test(uuid)).toBe(true);
      });
    });

    it('should reject invalid UUIDs', () => {
      const invalidUuids = [
        '550e8400-e29b-41d4-a716', // Too short
        '550e8400-e29b-41d4-a716-446655440000-extra', // Too long
        '550e8400-e29b-41d4-a716-44665544000g', // Invalid character
        'not-a-uuid',
        '550e8400e29b41d4a716446655440000', // No dashes
      ];

      invalidUuids.forEach((uuid) => {
        expect(ValidationPatterns.UUID.test(uuid)).toBe(false);
      });
    });
  });

  describe('Bitcoin Address Pattern', () => {
    it('should match valid segwit addresses (bc1)', () => {
      const validAddresses = [
        'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4',
        'bc1pw508d6qejxtdg4y5r3zarvary0c5xw7kw508d6qejxtdg4y5r3zarvary0c5xw7kw5rljs90',
      ];

      validAddresses.forEach((addr) => {
        expect(ValidationPatterns.BITCOIN_ADDRESS.test(addr)).toBe(true);
      });
    });

    it('should match valid legacy addresses (1)', () => {
      const validAddresses = [
        '1A1z7agoat7SFsd2137ZeL5cw3rCN6p4EU',
        '1AGNa15ZQXAZUgFiqJ2i7Z2DPU2J6hW62i',
      ];

      validAddresses.forEach((addr) => {
        expect(ValidationPatterns.BITCOIN_ADDRESS.test(addr)).toBe(true);
      });
    });

    it('should match valid multisig addresses (3)', () => {
      const validAddresses = [
        '3J98t1WpEZ73CNmYviecrnyiWrnqRhWNLy',
        '3M48KeWmqFRd4HiALZhZZkWXsJawypGBz61',
      ];

      validAddresses.forEach((addr) => {
        expect(ValidationPatterns.BITCOIN_ADDRESS.test(addr)).toBe(true);
      });
    });

    it('should reject invalid Bitcoin addresses', () => {
      const invalidAddresses = [
        '0x1234567890123456789012345678901234567890', // Ethereum
        'not-a-bitcoin-address',
        'bc1', // Too short
        '1A1z7agoat7SFsd2137ZeL5cw3rCN6p4EA', // Invalid checksum
      ];

      invalidAddresses.forEach((addr) => {
        expect(ValidationPatterns.BITCOIN_ADDRESS.test(addr)).toBe(false);
      });
    });
  });

  describe('Ethereum Address Pattern', () => {
    it('should match valid Ethereum addresses', () => {
      const validAddresses = [
        '0x1234567890123456789012345678901234567890',
        '0xAbCdEf1234567890AbCdEf1234567890AbCdEf12',
        '0x0000000000000000000000000000000000000000',
        '0xffffffffffffffffffffffffffffffffffffffff',
      ];

      validAddresses.forEach((addr) => {
        expect(ValidationPatterns.ETHEREUM_ADDRESS.test(addr)).toBe(true);
      });
    });

    it('should be case-insensitive', () => {
      const addr = '0x1234567890abcdef1234567890abcdef12345678';
      expect(ValidationPatterns.ETHEREUM_ADDRESS.test(addr.toLowerCase())).toBe(true);
      expect(ValidationPatterns.ETHEREUM_ADDRESS.test(addr.toUpperCase())).toBe(true);
    });

    it('should reject invalid Ethereum addresses', () => {
      const invalidAddresses = [
        '0x123', // Too short
        '1234567890123456789012345678901234567890', // Missing 0x
        '0x12345678901234567890123456789012345678901', // Too long
        '0xzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz', // Invalid characters
        'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4', // Bitcoin address
      ];

      invalidAddresses.forEach((addr) => {
        expect(ValidationPatterns.ETHEREUM_ADDRESS.test(addr)).toBe(false);
      });
    });
  });

  describe('TXID Pattern', () => {
    it('should match valid transaction IDs', () => {
      const validTxids = [
        '0000000000000000000000000000000000000000000000000000000000000000',
        'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
        '1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
      ];

      validTxids.forEach((txid) => {
        expect(ValidationPatterns.TXID.test(txid)).toBe(true);
      });
    });

    it('should be case-insensitive', () => {
      const txid = 'aBcDeF1234567890aBcDeF1234567890aBcDeF1234567890aBcDeF1234567890';
      expect(ValidationPatterns.TXID.test(txid.toLowerCase())).toBe(true);
      expect(ValidationPatterns.TXID.test(txid.toUpperCase())).toBe(true);
    });

    it('should reject invalid TXIDs', () => {
      const invalidTxids = [
        '1234567890', // Too short
        'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff' + 'ff', // Too long
        '0000000000000000000000000000000000000000000000000000000000000000zz', // Invalid chars
      ];

      invalidTxids.forEach((txid) => {
        expect(ValidationPatterns.TXID.test(txid)).toBe(false);
      });
    });
  });

  describe('Public Key Pattern', () => {
    it('should match valid compressed public keys', () => {
      const validKeys = [
        '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798',
        '02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7d91d92e47816a7b8',
        '02' + 'a'.repeat(64),
      ];

      validKeys.forEach((key) => {
        expect(ValidationPatterns.PUBLIC_KEY.test(key)).toBe(true);
      });
    });

    it('should reject invalid public keys', () => {
      const invalidKeys = [
        '0279be667ef9dcbbac', // Too short
        '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f817980000', // Too long
        '0379be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798', // Invalid prefix
        'not-a-public-key',
      ];

      invalidKeys.forEach((key) => {
        expect(ValidationPatterns.PUBLIC_KEY.test(key)).toBe(false);
      });
    });
  });

  describe('Hex Pattern', () => {
    it('should match valid hex strings with 0x prefix', () => {
      const validHex = [
        '0x',
        '0x1234',
        '0xabcdef',
        '0xABCDEF',
        '0x0000000000000000000000000000000000000000',
      ];

      validHex.forEach((hex) => {
        expect(ValidationPatterns.HEX.test(hex)).toBe(true);
      });
    });

    it('should reject invalid hex strings', () => {
      const invalidHex = [
        '1234', // Missing 0x
        '0x', // Empty is OK
        '0xZZZZ', // Invalid characters
      ];

      invalidHex.filter((h) => h !== '0x').forEach((hex) => {
        expect(ValidationPatterns.HEX.test(hex)).toBe(false);
      });
    });
  });

  describe('Numeric String Pattern', () => {
    it('should match valid numeric strings', () => {
      const validNumbers = [
        '0',
        '123',
        '999999999999999999',
        '1000000000000000000', // 1 ETH in wei
      ];

      validNumbers.forEach((num) => {
        expect(ValidationPatterns.NUMERIC_STRING.test(num)).toBe(true);
      });
    });

    it('should reject invalid numeric strings', () => {
      const invalidNumbers = [
        '-123', // Negative
        '12.34', // Decimal
        '1e10', // Scientific notation
        'abc123', // Mixed characters
        '1,000', // Comma separator
      ];

      invalidNumbers.forEach((num) => {
        expect(ValidationPatterns.NUMERIC_STRING.test(num)).toBe(false);
      });
    });
  });
});
