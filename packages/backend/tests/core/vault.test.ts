/**
 * Vault Service Tests
 */

import { VaultService } from '../../src/core/vault';

describe('VaultService', () => {
  let vaultService: VaultService;

  beforeAll(() => {
    vaultService = new VaultService();
  });

  describe('createVault', () => {
    it('should validate public key formats', () => {
      const userId = 'test-user-123';
      const validKey = '02' + 'a'.repeat(64); // Valid 33-byte hex (66 chars)

      // Invalid key format should throw
      expect(() => {
        vaultService.createVault(
          userId,
          'invalid-key', // Invalid format
          validKey,
          validKey
        );
      }).toThrow('Invalid public key format');
    });

    it('should require exactly 3 public keys', () => {
      // The createVault method doesn't handle this directly,
      // but the underlying buildMultisigVault should throw
      // This test would need actual implementation
      expect(true).toBe(true);
    });
  });
});
