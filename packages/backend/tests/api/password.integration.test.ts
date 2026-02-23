/**
 * Password API Integration Tests
 * Test complete password workflows
 */

import request from 'supertest';

describe('Password API Integration', () => {
  const testUserId = 'user-test-123';
  const testEmail = 'user@example.com';
  const authToken = 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...'; // Mock token

  describe('Password Change Flow', () => {
    it('should change password successfully', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/password/change')
        .set('Authorization', authToken)
        .send({
          currentPassword: 'OldPassword@123',
          newPassword: 'NewPassword@456',
          confirmPassword: 'NewPassword@456',
        })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.message).toMatch(/changed successfully/i);
    });

    it('should validate password complexity on change', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/password/change')
        .set('Authorization', authToken)
        .send({
          currentPassword: 'OldPassword@123',
          newPassword: 'weak',
          confirmPassword: 'weak',
        })
        .expect(400);

      expect(res.body.error).toMatch(/complexity|requirements/i);
      expect(res.body.requirements).toBeDefined();
    });

    it('should ensure password confirmation matches', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/password/change')
        .set('Authorization', authToken)
        .send({
          currentPassword: 'OldPassword@123',
          newPassword: 'NewPassword@456',
          confirmPassword: 'DifferentPassword@789',
        })
        .expect(400);

      expect(res.body.error).toMatch(/do not match/i);
    });

    it('should require all password fields', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/password/change')
        .set('Authorization', authToken)
        .send({
          currentPassword: 'OldPassword@123',
          // missing newPassword and confirmPassword
        })
        .expect(400);

      expect(res.body.error).toMatch(/required/i);
    });

    it('should require authentication for password change', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/password/change')
        .send({
          currentPassword: 'OldPassword@123',
          newPassword: 'NewPassword@456',
          confirmPassword: 'NewPassword@456',
        })
        .expect(401);

      expect(res.body.error).toBeDefined();
    });
  });

  describe('Password Reset Flow', () => {
    it('should request password reset', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/password/reset-request')
        .send({ email: testEmail })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.resetToken).toBeDefined();
      expect(res.body.data.message).toMatch(/email sent/i);
    });

    it('should reject invalid email on reset request', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/password/reset-request')
        .send({ email: 'invalid-email' })
        .expect(400);

      expect(res.body.error).toBeDefined();
    });

    it('should confirm password reset', async () => {
      // First request reset
      const resetRes = await request('http://localhost:3000')
        .post('/api/password/reset-request')
        .send({ email: testEmail })
        .expect(200);

      const resetToken = resetRes.body.data.resetToken;

      // Then confirm with new password
      const confirmRes = await request('http://localhost:3000')
        .post('/api/password/reset-confirm')
        .send({
          token: resetToken,
          email: testEmail,
          newPassword: 'ResetPassword@123',
          confirmPassword: 'ResetPassword@123',
        })
        .expect(200);

      expect(confirmRes.body.success).toBe(true);
      expect(confirmRes.body.data.message).toMatch(/reset successfully/i);
    });

    it('should reject invalid reset token', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/password/reset-confirm')
        .send({
          token: 'invalid-token-12345',
          email: testEmail,
          newPassword: 'ResetPassword@123',
          confirmPassword: 'ResetPassword@123',
        })
        .expect(401);

      expect(res.body.error).toMatch(/invalid|expired/i);
    });

    it('should reject expired reset token', async () => {
      // Simulate old token by waiting or using timestamp
      const res = await request('http://localhost:3000')
        .post('/api/password/reset-confirm')
        .send({
          token: 'expired-token-12345',
          email: testEmail,
          newPassword: 'ResetPassword@123',
          confirmPassword: 'ResetPassword@123',
        })
        .expect(401);

      expect(res.body.error).toMatch(/expired/i);
    });

    it('should validate password complexity on reset', async () => {
      const resetRes = await request('http://localhost:3000')
        .post('/api/password/reset-request')
        .send({ email: testEmail })
        .expect(200);

      const resetToken = resetRes.body.data.resetToken;

      const res = await request('http://localhost:3000')
        .post('/api/password/reset-confirm')
        .send({
          token: resetToken,
          email: testEmail,
          newPassword: 'weak',
          confirmPassword: 'weak',
        })
        .expect(400);

      expect(res.body.error).toMatch(/complexity|requirements/i);
    });

    it('should prevent token reuse', async () => {
      const resetRes = await request('http://localhost:3000')
        .post('/api/password/reset-request')
        .send({ email: testEmail })
        .expect(200);

      const resetToken = resetRes.body.data.resetToken;

      // First use
      await request('http://localhost:3000')
        .post('/api/password/reset-confirm')
        .send({
          token: resetToken,
          email: testEmail,
          newPassword: 'ResetPassword@123',
          confirmPassword: 'ResetPassword@123',
        })
        .expect(200);

      // Try to reuse same token
      const secondRes = await request('http://localhost:3000')
        .post('/api/password/reset-confirm')
        .send({
          token: resetToken,
          email: testEmail,
          newPassword: 'AnotherPassword@456',
          confirmPassword: 'AnotherPassword@456',
        })
        .expect(401);

      expect(secondRes.body.error).toBeDefined();
    });
  });

  describe('Password Strength Checking', () => {
    it('should check password strength', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/password/strength')
        .send({ password: 'StrongPassword@123XYZ' })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.score).toBeDefined();
      expect(res.body.data.strength).toBeDefined();
      expect(res.body.data.feedback).toBeDefined();
    });

    it('should rate weak passwords', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/password/strength')
        .send({ password: 'weak' })
        .expect(200);

      expect(res.body.data.score).toBeLessThan(3);
    });

    it('should rate strong passwords', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/password/strength')
        .send({ password: 'VeryStrongPassword@123WithNumbers' })
        .expect(200);

      expect(res.body.data.score).toBeGreaterThanOrEqual(4);
    });

    it('should provide improvement feedback', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/password/strength')
        .send({ password: 'Password' })
        .expect(200);

      expect(res.body.data.feedback.length).toBeGreaterThan(0);
    });

    it('should check requirements in strength response', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/password/strength')
        .send({ password: 'Test@1234567890' })
        .expect(200);

      expect(res.body.data.requirements).toBeDefined();
      expect(res.body.data.meetsRequirements).toBeDefined();
    });
  });

  describe('Password Requirements', () => {
    it('should get password requirements', async () => {
      const res = await request('http://localhost:3000')
        .get('/api/password/requirements')
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.minLength).toBeGreaterThanOrEqual(12);
      expect(res.body.data.maxLength).toBeDefined();
      expect(res.body.data.requireUppercase).toBe(true);
      expect(res.body.data.requireLowercase).toBe(true);
      expect(res.body.data.requireNumbers).toBe(true);
      expect(res.body.data.requireSymbols).toBe(true);
    });

    it('should show allowed symbols', async () => {
      const res = await request('http://localhost:3000')
        .get('/api/password/requirements')
        .expect(200);

      expect(res.body.data.symbolsAllowed).toBeDefined();
      expect(res.body.data.symbolsAllowed.length).toBeGreaterThan(0);
    });
  });

  describe('Password Validation', () => {
    it('should validate password format', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/password/validate')
        .send({ password: 'ValidPassword@123' })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.valid).toBeDefined();
    });

    it('should report validation errors', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/password/validate')
        .send({ password: 'weak' })
        .expect(200);

      expect(res.body.data.valid).toBe(false);
      expect(res.body.data.errors.length).toBeGreaterThan(0);
    });
  });

  describe('Temporary Password Generation', () => {
    it('should generate temporary password (admin only)', async () => {
      const adminToken = 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...'; // Admin token
      const res = await request('http://localhost:3000')
        .post('/api/password/generate-temporary')
        .set('Authorization', adminToken)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.tempPassword).toBeDefined();
      expect(res.body.data.tempPassword.length).toBeGreaterThanOrEqual(12);
    });

    it('should reject non-admin access', async () => {
      const userToken = 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...'; // Regular user token
      const res = await request('http://localhost:3000')
        .post('/api/password/generate-temporary')
        .set('Authorization', userToken)
        .expect(403);

      expect(res.body.error).toMatch(/admin/i);
    });
  });

  describe('Password History', () => {
    it('should retrieve password history', async () => {
      const res = await request('http://localhost:3000')
        .get('/api/password/history')
        .set('Authorization', authToken)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.history).toBeDefined();
      expect(res.body.data.history.count).toBeGreaterThanOrEqual(0);
    });

    it('should show reuse prevention policy', async () => {
      const res = await request('http://localhost:3000')
        .get('/api/password/history')
        .set('Authorization', authToken)
        .expect(200);

      expect(res.body.data.history.preventReuseCount).toBeGreaterThan(0);
    });

    it('should prevent password reuse', async () => {
      // Change to new password
      await request('http://localhost:3000')
        .post('/api/password/change')
        .set('Authorization', authToken)
        .send({
          currentPassword: 'OldPassword@123',
          newPassword: 'NewPassword@456',
          confirmPassword: 'NewPassword@456',
        })
        .expect(200);

      // Try to reuse old password
      const res = await request('http://localhost:3000')
        .post('/api/password/change')
        .set('Authorization', authToken)
        .send({
          currentPassword: 'NewPassword@456',
          newPassword: 'OldPassword@123', // Attempt to reuse
          confirmPassword: 'OldPassword@123',
        })
        .expect(400);

      expect(res.body.error).toMatch(/history|reused/i);
    });
  });

  describe('Security', () => {
    it('should not expose password in response', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/password/change')
        .set('Authorization', authToken)
        .send({
          currentPassword: 'OldPassword@123',
          newPassword: 'NewPassword@456',
          confirmPassword: 'NewPassword@456',
        })
        .expect(200);

      expect(JSON.stringify(res.body)).not.toMatch(/password/i);
    });

    it('should require authentication for password change', async () => {
      const res = await request('http://localhost:3000')
        .post('/api/password/change')
        .send({
          currentPassword: 'OldPassword@123',
          newPassword: 'NewPassword@456',
          confirmPassword: 'NewPassword@456',
        })
        .expect(401);

      expect(res.body.error).toBeDefined();
    });

    it('should rate limit password reset requests', async () => {
      // Make multiple reset requests
      for (let i = 0; i < 10; i++) {
        await request('http://localhost:3000')
          .post('/api/password/reset-request')
          .send({ email: `user${i}@example.com` });
      }

      // 11th request should be rate limited
      const res = await request('http://localhost:3000')
        .post('/api/password/reset-request')
        .send({ email: 'another@example.com' })
        .expect(429);

      expect(res.body.error).toMatch(/rate limit/i);
    });
  });
});
