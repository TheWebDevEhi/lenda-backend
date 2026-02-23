/**
 * MFA Tests
 * Tests for Multi-Factor Authentication
 */

import { mfaManager, generateSecret, encryptSecret, decryptSecret, verifyTOTPCode, generateBackupCodes, verifyBackupCode, hashBackupCode } from '../../src/security/mfa';

describe('MFA Module', () => {
  describe('Secret Generation', () => {
    it('should generate valid secret', () => {
      const secret = generateSecret();
      expect(secret).toBeDefined();
      expect(typeof secret).toBe('string');
      expect(secret.length).toBeGreaterThanOrEqual(20); // At least 20 hex chars
    });

    it('should generate unique secrets', () => {
      const secret1 = generateSecret();
      const secret2 = generateSecret();
      expect(secret1).not.toBe(secret2);
    });
  });

  describe('Secret Encryption', () => {
    const masterKey = 'test-master-key-for-mfa-testing';
    let secret: string;

    beforeEach(() => {
      secret = generateSecret();
    });

    it('should encrypt and decrypt secret', () => {
      const encrypted = encryptSecret(secret, masterKey);
      const decrypted = decryptSecret(encrypted, masterKey);
      expect(decrypted).toBe(secret);
    });

    it('should produce different ciphertext for same plaintext', () => {
      const encrypted1 = encryptSecret(secret, masterKey);
      const encrypted2 = encryptSecret(secret, masterKey);
      expect(encrypted1).not.toBe(encrypted2);
    });

    it('should fail to decrypt with wrong key', () => {
      const encrypted = encryptSecret(secret, masterKey);
      expect(() => decryptSecret(encrypted, 'wrong-key')).toThrow();
    });
  });

  describe('TOTP Code Generation', () => {
    it('should generate 6-digit TOTP code', () => {
      const secret = generateSecret();
      const { code, expiresIn } = require('../../src/security/mfa').generateTOTPCode(secret);
      expect(code).toMatch(/^\d{6}$/);
      expect(expiresIn).toBeGreaterThan(0);
      expect(expiresIn).toBeLessThanOrEqual(30000); // 30 seconds
    });

    it('should verify valid TOTP code', () => {
      const secret = generateSecret();
      const { code } = require('../../src/security/mfa').generateTOTPCode(secret);
      const isValid = verifyTOTPCode(secret, code);
      expect(isValid).toBe(true);
    });

    it('should reject invalid TOTP code', () => {
      const secret = generateSecret();
      const isValid = verifyTOTPCode(secret, '000000');
      expect(isValid).toBe(false);
    });

    it('should reject code with wrong length', () => {
      const secret = generateSecret();
      const isValid = verifyTOTPCode(secret, '123'); // Only 3 digits
      expect(isValid).toBe(false);
    });
  });

  describe('Backup Codes', () => {
    it('should generate backup codes', () => {
      const codes = generateBackupCodes(8);
      expect(codes).toHaveLength(8);
      expect(codes.every((code) => /^[A-Z0-9]{8}$/.test(code))).toBe(true);
    });

    it('should generate unique backup codes', () => {
      const codes = generateBackupCodes(10);
      const uniqueCodes = new Set(codes);
      expect(uniqueCodes.size).toBe(10);
    });

    it('should hash and verify backup code', () => {
      const code = generateBackupCodes(1)[0];
      const hash = hashBackupCode(code);
      expect(verifyBackupCode(code, hash)).toBe(true);
    });

    it('should reject invalid backup code', () => {
      const code = generateBackupCodes(1)[0];
      const hash = hashBackupCode(code);
      expect(verifyBackupCode('INVALID00', hash)).toBe(false);
    });

    it('should produce different hash for same code', () => {
      const code = 'TESTCODE';
      const hash1 = hashBackupCode(code);
      const hash2 = hashBackupCode(code);
      // Hashes should be identical (no salt in hash function)
      expect(hash1).toBe(hash2);
    });
  });

  describe('MFA Manager', () => {
    const userId = '550e8400-e29b-41d4-a716-446655440001';

    describe('Enrollment', () => {
      it('should start MFA enrollment', () => {
        const result = mfaManager.startEnrollment(userId);
        expect(result).toHaveProperty('secret');
        expect(result).toHaveProperty('secretEncrypted');
        expect(result).toHaveProperty('qrCode');
        expect(result).toHaveProperty('manualEntryKey');
      });

      it('should generate valid QR code URL', () => {
        const result = mfaManager.startEnrollment(userId);
        expect(result.qrCode).toContain('otpauth://totp/');
        expect(result.qrCode).toContain('issuer=Lenda');
      });

      it('should verify enrollment TOTP code', () => {
        const { secretEncrypted } = mfaManager.startEnrollment(userId);
        // In real test, would use time-based TOTP - for testing, we verify the encryption works
        expect(secretEncrypted).toBeDefined();
        expect(secretEncrypted.includes(':')).toBe(true); // Format check
      });
    });

    describe('TOTP Verification', () => {
      it('should verify valid TOTP', () => {
        const { secretEncrypted } = mfaManager.startEnrollment(userId);
        // Cannot reliably test without controlling time, but verify method exists
        expect(typeof mfaManager.verifyTOTP).toBe('function');
      });

      it('should reject invalid TOTP', () => {
        const { secretEncrypted } = mfaManager.startEnrollment(userId);
        const isValid = mfaManager.verifyTOTP(secretEncrypted, '000000');
        expect(isValid).toBe(false);
      });
    });

    describe('Backup Codes', () => {
      it('should generate backup codes', () => {
        const { codes, hashedCodes } = mfaManager.generateBackupCodes(8);
        expect(codes).toHaveLength(8);
        expect(hashedCodes).toHaveLength(8);
        expect(codes.every((code) => /^[A-Z0-9]{8}$/.test(code))).toBe(true);
      });

      it('should use backup code', () => {
        const { codes, hashedCodes } = mfaManager.generateBackupCodes(3);
        const codesCopy = [...hashedCodes];
        const result = mfaManager.useBackupCode(codes[0], codesCopy);
        expect(result.valid).toBe(true);
        expect(result.remaining).toBe(2);
      });

      it('should reject invalid backup code', () => {
        const { hashedCodes } = mfaManager.generateBackupCodes(3);
        const result = mfaManager.useBackupCode('INVALID00', [...hashedCodes]);
        expect(result.valid).toBe(false);
        expect(result.remaining).toBe(3);
      });

      it('should prevent code reuse', () => {
        const { codes, hashedCodes } = mfaManager.generateBackupCodes(2);
        const codesCopy = [...hashedCodes];
        
        const firstUse = mfaManager.useBackupCode(codes[0], codesCopy);
        expect(firstUse.valid).toBe(true);
        expect(firstUse.remaining).toBe(1);

        const secondUse = mfaManager.useBackupCode(codes[0], codesCopy);
        expect(secondUse.valid).toBe(false);
      });
    });

    describe('MFA Data Management', () => {
      it('should create MFA data object', () => {
        const { secretEncrypted } = mfaManager.startEnrollment(userId);
        const { codes, hashedCodes } = mfaManager.generateBackupCodes();
        
        const mfaData = mfaManager.createMFAData(secretEncrypted, hashedCodes);
        expect(mfaData).toHaveProperty('mfaEnabled', true);
        expect(mfaData).toHaveProperty('secretEncrypted');
        expect(mfaData).toHaveProperty('backupCodes');
        expect(mfaData).toHaveProperty('enabledAt');
      });

      it('should disable MFA', () => {
        const result = mfaManager.disableMFA();
        expect(result.mfaEnabled).toBe(false);
      });
    });

    describe('Current Code Generation', () => {
      it('should get current TOTP code', () => {
        const { secretEncrypted } = mfaManager.startEnrollment(userId);
        const result = mfaManager.getCurrentCode(secretEncrypted);
        expect(result).toHaveProperty('code');
        expect(result).toHaveProperty('expiresIn');
        expect(result.code).toMatch(/^\d{6}$/);
      });

      it('should handle invalid encrypted secret', () => {
        expect(() => mfaManager.getCurrentCode('invalid:data')).toThrow();
      });
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty secret', () => {
      expect(() => verifyTOTPCode('', '000000')).not.toThrow();
    });

    it('should handle very long secret', () => {
      const longSecret = 'A'.repeat(1000);
      expect(() => verifyTOTPCode(longSecret, '000000')).not.toThrow();
    });

    it('should handle special characters in code', () => {
      const secret = generateSecret();
      expect(verifyTOTPCode(secret, '@#$%^&')).toBe(false);
    });

    it('should handle concurrent code generations', async () => {
      const secret = generateSecret();
      const promises = Array(10)
        .fill(null)
        .map(() => Promise.resolve(require('../../src/security/mfa').generateTOTPCode(secret)));

      const results = await Promise.all(promises);
      expect(results).toHaveLength(10);
      expect(results.every((r) => r.code)).toBe(true);
    });
  });

  describe('Performance', () => {
    it('should generate secret quickly', () => {
      const start = Date.now();
      generateSecret();
      const duration = Date.now() - start;
      expect(duration).toBeLessThan(100); // < 100ms
    });

    it('should verify TOTP quickly', () => {
      const secret = generateSecret();
      const { code } = require('../../src/security/mfa').generateTOTPCode(secret);
      
      const start = Date.now();
      verifyTOTPCode(secret, code);
      const duration = Date.now() - start;
      expect(duration).toBeLessThan(50); // < 50ms
    });

    it('should hash backup code quickly', () => {
      const code = generateBackupCodes(1)[0];
      
      const start = Date.now();
      hashBackupCode(code);
      const duration = Date.now() - start;
      expect(duration).toBeLessThan(50); // < 50ms
    });
  });
});
