/**
 * Tests for Secrets Management Module
 */

import { SecretsManager } from '../../../src/security/secrets';

describe('SecretsManager', () => {
  let secretsManager: SecretsManager;
  const testMasterKey = '0'.repeat(64); // 32 bytes in hex

  beforeEach(() => {
    secretsManager = new SecretsManager(testMasterKey);
  });

  describe('storeSecret', () => {
    test('should encrypt and store a secret', async () => {
      const result = await secretsManager.storeSecret('API_KEY', 'secret-value-123');
      expect(result).toBeDefined();
      expect(result.name).toBe('API_KEY');
      expect(result.version).toBe(1);
      expect(result.id).toBeDefined();
    });

    test('should set expiration if provided', async () => {
      const expiresIn = 60 * 60 * 1000; // 1 hour
      const result = await secretsManager.storeSecret('TEMP_KEY', 'temp-value', expiresIn);
      expect(result.expiresAt).toBeDefined();
    });
  });

  describe('getSecret', () => {
    test('should decrypt and retrieve a stored secret', async () => {
      const stored = await secretsManager.storeSecret('TEST_KEY', 'test-secret');
      const retrieved = await secretsManager.getSecret(stored.id);
      expect(retrieved).toBe('test-secret');
    });

    test('should throw error for expired secret', async () => {
      const expiresIn = -1000; // Already expired
      const stored = await secretsManager.storeSecret('EXPIRED_KEY', 'expired', expiresIn);
      
      await expect(secretsManager.getSecret(stored.id)).rejects.toThrow();
    });

    test('should increment access count on retrieval', async () => {
      const stored = await secretsManager.storeSecret('COUNT_KEY', 'value');
      
      let metadata = await secretsManager.getSecretMetadata(stored.id);
      expect(metadata.accessCount).toBe(0);
      
      await secretsManager.getSecret(stored.id);
      metadata = await secretsManager.getSecretMetadata(stored.id);
      expect(metadata.accessCount).toBe(1);
    });
  });

  describe('rotateSecret', () => {
    test('should rotate secret to new version', async () => {
      const stored = await secretsManager.storeSecret('ROTATE_KEY', 'old-value');
      const rotated = await secretsManager.rotateSecret(stored.id, 'new-value');
      
      expect(rotated.version).toBe(2);
      expect(rotated.rotatedAt).toBeDefined();
    });

    test('should retrieve new value after rotation', async () => {
      const stored = await secretsManager.storeSecret('ROTATE_KEY_2', 'old-value');
      await secretsManager.rotateSecret(stored.id, 'new-value');
      
      const retrieved = await secretsManager.getSecret(stored.id);
      expect(retrieved).toBe('new-value');
    });
  });

  describe('revokeSecret', () => {
    test('should revoke a secret', async () => {
      const stored = await secretsManager.storeSecret('REVOKE_KEY', 'value');
      await secretsManager.revokeSecret(stored.id);
      
      await expect(secretsManager.getSecret(stored.id)).rejects.toThrow();
    });
  });

  describe('getAuditLog', () => {
    test('should track all secret operations', async () => {
      const stored = await secretsManager.storeSecret('AUDIT_KEY', 'value');
      
      await secretsManager.getSecret(stored.id);
      await secretsManager.rotateSecret(stored.id, 'new-value');
      const auditLog = await secretsManager.getAuditLog(stored.id);
      
      expect(auditLog.length).toBeGreaterThan(0);
      expect(auditLog.some(log => log.action === 'created')).toBe(true);
      expect(auditLog.some(log => log.action === 'accessed')).toBe(true);
      expect(auditLog.some(log => log.action === 'rotated')).toBe(true);
    });
  });
});
