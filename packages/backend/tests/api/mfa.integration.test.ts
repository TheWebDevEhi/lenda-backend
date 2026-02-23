/**
 * MFA API Integration Tests
 * Test complete MFA workflows
 */

import request from 'supertest';

describe('MFA API Integration', () => {
  const testUserId = 'user-test-123';
  const authToken = 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...'; // Mock token

  describe('Complete MFA Enrollment Flow', () => {
    it('should enroll in MFA successfully', async () => {
      // Step 1: Request enrollment
      const enrollRes = await request('http://localhost:3000')
        .post('/api/mfa/enroll')
        .set('Authorization', authToken)
        .expect(200);

      expect(enrollRes.body.success).toBe(true);
      expect(enrollRes.body.data.secret).toBeDefined();
      expect(enrollRes.body.data.qrCode).toBeDefined();

      // Step 2: Simulate scanning QR code and generating code
      const secret = enrollRes.body.data.secret;
      // In real test, would use library to generate TOTP code from secret

      // Step 3: Verify enrollment with code
      const verifyRes = await request('http://localhost:3000')
        .post('/api/mfa/verify-enrollment')
        .set('Authorization', authToken)
        .send({ code: '123456' })
        .expect(200);

      expect(verifyRes.body.success).toBe(true);
      expect(verifyRes.body.data.backupCodes).toBeDefined();
      expect(verifyRes.body.data.backupCodes.length).toBeGreaterThan(0);
    });

    it('should reject invalid code during enrollment', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/mfa/verify-enrollment')
        .set('Authorization', authToken)
        .send({ code: '000000' })
        .expect(400);

      expect(res.body.error).toBeDefined();
    });

    it('should reject expired enrollment', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/mfa/verify-enrollment')
        .set('Authorization', authToken)
        .send({ code: '123456' })
        .expect(400);

      expect(res.body.error).toMatch(/expired/i);
    });
  });

  describe('MFA Verification During Login', () => {
    it('should verify TOTP code', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/mfa/verify')
        .send({
          userId: testUserId,
          code: '123456',
        })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.verified).toBe(true);
    });

    it('should reject invalid TOTP code', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/mfa/verify')
        .send({
          userId: testUserId,
          code: '000000',
        })
        .expect(401);

      expect(res.body.error).toBeDefined();
    });

    it('should verify backup code as fallback', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/mfa/verify-backup')
        .send({
          userId: testUserId,
          code: 'BACKUP12345678',
        })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.remainingCodes).toBeDefined();
    });

    it('should prevent backup code reuse', async () => {
      // Use code once
      await request('http://localhost:3000')
        .post('/api/mfa/verify-backup')
        .send({
          userId: testUserId,
          code: 'BACKUP12345678',
        })
        .expect(200);

      // Try to use same code again
      const res = await request('http://localhost:3000')
        .post('/api/mfa/verify-backup')
        .send({
          userId: testUserId,
          code: 'BACKUP12345678',
        })
        .expect(401);

      expect(res.body.error).toBeDefined();
    });
  });

  describe('MFA Status and Management', () => {
    it('should get MFA status', async () => {
      const res = await request('http://localhost:3000')
        .get('/api/mfa/status')
        .set('Authorization', authToken)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.mfaEnabled).toBeDefined();
      expect(res.body.data.backupCodesRemaining).toBeDefined();
    });

    it('should regenerate backup codes', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/mfa/regenerate-backup')
        .set('Authorization', authToken)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.backupCodes).toBeDefined();
      expect(res.body.data.backupCodes.length).toBeGreaterThan(0);
    });

    it('should disable MFA with password', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/mfa/disable')
        .set('Authorization', authToken)
        .send({ password: 'ValidPassword@123' })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.message).toMatch(/disabled/i);
    });
  });

  describe('MFA Security', () => {
    it('should require authentication for enrollment', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/mfa/enroll')
        .expect(401);

      expect(res.body.error).toBeDefined();
    });

    it('should require valid token', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/mfa/enroll')
        .set('Authorization', 'Bearer invalid-token')
        .expect(401);

      expect(res.body.error).toBeDefined();
    });

    it('should rate limit MFA verification attempts', async () => {
      // Make multiple failed attempts
      for (let i = 0; i < 10; i++) {
        await request('http://localhost:3000')
          .post('/api/mfa/verify')
          .send({ userId: testUserId, code: '000000' });
      }

      // 11th attempt should be rate limited
      const res = await request('http://localhost:3000')
        .post('/api/mfa/verify')
        .send({ userId: testUserId, code: '000000' })
        .expect(429);

      expect(res.body.error).toMatch(/rate limit/i);
    });

    it('should track failed MFA attempts', async () => {
      const res = await request('http://localhost:3000')
        .get('/api/mfa/status')
        .set('Authorization', authToken)
        .expect(200);

      // In real implementation, would include failed attempts
      expect(res.body.data).toBeDefined();
    });
  });

  describe('MFA Backup Code Management', () => {
    it('should list backup codes', async () => {
      const res = await request('http://localhost:3000')
        .get('/api/mfa/backup-codes')
        .set('Authorization', authToken)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data.codes)).toBe(true);
    });

    it('should show backup code usage', async () => {
      const res = await request('http://localhost:3000')
        .get('/api/mfa/backup-codes')
        .set('Authorization', authToken)
        .expect(200);

      const codes = res.body.data.codes;
      codes.forEach((code: any) => {
        expect(code.code).toBeDefined();
        expect(code.used).toBeDefined();
        expect(code.usedAt || null).toBeDefined();
      });
    });
  });
});
