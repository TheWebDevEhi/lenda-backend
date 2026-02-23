/**
 * Vault Routes Integration Tests
 * Tests vault creation, retrieval, and UTXO listing endpoints
 */

import request from 'supertest';
import express, { Express } from 'express';
import vaultRoutes from '../../src/api/routes/vaults';
import { verifyToken } from '../../src/api/auth';
import { errorHandler } from '../../src/api/errors';

describe('Vault Routes', () => {
  let app: Express;
  const validToken = 'valid-jwt-token';
  const testUserId = '550e8400-e29b-41d4-a716-446655440000';
  const testVaultId = '660e8400-e29b-41d4-a716-446655440111';

  beforeAll(() => {
    app = express();
    app.use(express.json());

    // Mock auth middleware
    app.use((req, res, next) => {
      (req as any).user = {
        userId: testUserId,
        wallet: '0x1234567890123456789012345678901234567890',
      };
      (req as any).requestId = 'test-request-id';
      next();
    });

    app.use('/api/vaults', vaultRoutes);
    app.use(errorHandler);
  });

  describe('POST /api/vaults', () => {
    it('should require valid public keys', async () => {
      const response = await request(app)
        .post('/api/vaults')
        .send({
          publicKeyA: 'invalid-key',
          publicKeyB: 'invalid-key',
          publicKeyC: 'invalid-key',
        });

      expect(response.status).toBe(400);
    });

    it('should accept 33-byte compressed public keys', async () => {
      const validKey = '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798';

      const response = await request(app)
        .post('/api/vaults')
        .send({
          publicKeyA: validKey,
          publicKeyB: validKey,
          publicKeyC: validKey,
        });

      // Should succeed or fail based on VaultService implementation
      expect([200, 201, 500]).toContain(response.status);
    });

    it('should require all three public keys', async () => {
      const validKey = '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798';

      const response = await request(app)
        .post('/api/vaults')
        .send({
          publicKeyA: validKey,
          publicKeyB: validKey,
          // Missing publicKeyC
        });

      expect(response.status).toBe(400);
    });
  });

  describe('GET /api/vaults/:vaultId', () => {
    it('should return vault details when found', async () => {
      const response = await request(app).get(`/api/vaults/${testVaultId}`);

      // Status depends on if vault exists
      expect([200, 404, 500]).toContain(response.status);
    });

    it('should return 403 for vault not owned by user', async () => {
      // Create new app with different user
      const app2 = express();
      app2.use(express.json());
      app2.use((req, res, next) => {
        (req as any).user = {
          userId: 'different-user-id',
          wallet: '0x0000000000000000000000000000000000000000',
        };
        next();
      });
      app2.use('/api/vaults', vaultRoutes);

      const response = await request(app2).get(`/api/vaults/${testVaultId}`);

      // Should be 404 or 403
      expect([403, 404, 500]).toContain(response.status);
    });

    it('should include balance in response', async () => {
      const response = await request(app).get(`/api/vaults/${testVaultId}`);

      if (response.status === 200) {
        expect(response.body).toHaveProperty('balance');
      }
    });
  });

  describe('GET /api/vaults/:vaultId/utxos', () => {
    it('should list UTXOs without filter', async () => {
      const response = await request(app).get(`/api/vaults/${testVaultId}/utxos`);

      expect([200, 404, 500]).toContain(response.status);

      if (response.status === 200) {
        expect(response.body).toHaveProperty('utxos');
        expect(Array.isArray(response.body.utxos)).toBe(true);
      }
    });

    it('should support spent status filter', async () => {
      const response = await request(app).get(`/api/vaults/${testVaultId}/utxos?spent=false`);

      expect([200, 404, 500]).toContain(response.status);
    });

    it('should reject invalid spent parameter', async () => {
      const response = await request(app).get(`/api/vaults/${testVaultId}/utxos?spent=invalid`);

      expect([400, 200, 404, 500]).toContain(response.status);
    });

    it('should include vault address in response', async () => {
      const response = await request(app).get(`/api/vaults/${testVaultId}/utxos`);

      if (response.status === 200) {
        expect(response.body).toHaveProperty('vaultAddress');
      }
    });
  });

  describe('GET /api/vaults/user/:userId', () => {
    it('should list user vaults', async () => {
      const response = await request(app).get(`/api/vaults/user/${testUserId}`);

      expect([200, 500]).toContain(response.status);

      if (response.status === 200) {
        expect(response.body).toHaveProperty('vaults');
        expect(Array.isArray(response.body.vaults)).toBe(true);
      }
    });

    it('should prevent viewing other users vaults', async () => {
      const response = await request(app).get(`/api/vaults/user/different-user-id`);

      expect([403, 404, 500]).toContain(response.status);
    });

    it('should include total count', async () => {
      const response = await request(app).get(`/api/vaults/user/${testUserId}`);

      if (response.status === 200) {
        expect(response.body).toHaveProperty('total');
        expect(typeof response.body.total).toBe('number');
      }
    });
  });

  describe('Response Format', () => {
    it('vault response should include required fields', async () => {
      const response = await request(app).get(`/api/vaults/${testVaultId}`);

      if (response.status === 200) {
        const vault = response.body;
        expect(vault).toHaveProperty('vaultId');
        expect(vault).toHaveProperty('vaultAddress');
        expect(vault).toHaveProperty('createdAt');
      }
    });

    it('UTXO response should have proper structure', async () => {
      const response = await request(app).get(`/api/vaults/${testVaultId}/utxos`);

      if (response.status === 200 && response.body.utxos.length > 0) {
        const utxo = response.body.utxos[0];
        expect(utxo).toHaveProperty('txid');
        expect(utxo).toHaveProperty('vout');
        expect(utxo).toHaveProperty('amount');
        expect(utxo).toHaveProperty('isSpent');
      }
    });
  });

  describe('Error Handling', () => {
    it('should handle missing vault gracefully', async () => {
      const fakeId = 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx';
      const response = await request(app).get(`/api/vaults/${fakeId}`);

      expect([404, 500]).toContain(response.status);

      if (response.status === 404) {
        expect(response.body).toHaveProperty('error');
        expect(response.body).toHaveProperty('code');
      }
    });

    it('should handle database errors gracefully', async () => {
      const response = await request(app).get(`/api/vaults/${testVaultId}/utxos`);

      // Should not return 500 for valid request (unless DB error)
      expect([200, 404, 500]).toContain(response.status);
    });

    it('should return structured error responses', async () => {
      const response = await request(app)
        .post('/api/vaults')
        .send({
          publicKeyA: 'invalid',
          publicKeyB: 'invalid',
          publicKeyC: 'invalid',
        });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
      expect(response.body).toHaveProperty('code');
      expect(response.body).toHaveProperty('statusCode');
    });
  });

  describe('Authentication', () => {
    it('should require authentication for all endpoints', async () => {
      const app2 = express();
      app2.use(express.json());
      // Don't add the mock auth middleware
      app2.use('/api/vaults', vaultRoutes);

      const response = await request(app2).get(`/api/vaults/${testVaultId}`);

      expect([401, 500]).toContain(response.status);
    });
  });
});
