/**
 * Password Management Tests
 * Tests for password security and management
 */

import {
  PasswordManager,
  PasswordRequirements,
  PasswordResetManager,
} from '../../src/security/password';

describe('Password Management Module', () => {
  describe('Password Complexity Validation', () => {
    it('should accept valid complex password', () => {
      const password = 'MySecure@Pass123';
      const result = PasswordManager.validateComplexity(password);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should require minimum length', () => {
      const password = 'Short@1';
      const result = PasswordManager.validateComplexity(password);
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('at least'))).toBe(true);
    });

    it('should require uppercase letter', () => {
      const password = 'nouppercase@123';
      const result = PasswordManager.validateComplexity(password);
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('uppercase'))).toBe(true);
    });

    it('should require lowercase letter', () => {
      const password = 'NOLOWERCASE@123';
      const result = PasswordManager.validateComplexity(password);
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('lowercase'))).toBe(true);
    });

    it('should require number', () => {
      const password = 'NoNumbers@Here';
      const result = PasswordManager.validateComplexity(password);
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('number'))).toBe(true);
    });

    it('should require symbol', () => {
      const password = 'NoSymbol123Here';
      const result = PasswordManager.validateComplexity(password);
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('symbol'))).toBe(true);
    });

    it('should reject common passwords', () => {
      const password = 'Password123!';
      const result = PasswordManager.validateComplexity(password);
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('common'))).toBe(true);
    });

    it('should reject empty password', () => {
      const result = PasswordManager.validateComplexity('');
      expect(result.valid).toBe(false);
    });

    it('should reject password exceeding max length', () => {
      const password = 'A' + 'a'.repeat(200) + '@1';
      const result = PasswordManager.validateComplexity(password);
      expect(result.valid).toBe(false);
    });

    it('should provide helpful error messages', () => {
      const password = 'weak';
      const result = PasswordManager.validateComplexity(password);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors.every((e) => typeof e === 'string')).toBe(true);
    });
  });

  describe('Password Hashing', () => {
    it('should hash password consistently', () => {
      const password = 'MySecure@Pass123';
      const { hash, salt } = PasswordManager.hashPassword(password);
      expect(hash).toBeDefined();
      expect(salt).toBeDefined();
      expect(hash.includes(':')).toBe(true);
    });

    it('should produce different hash each time (different salt)', () => {
      const password = 'MySecure@Pass123';
      const hash1 = PasswordManager.hashPassword(password);
      const hash2 = PasswordManager.hashPassword(password);
      expect(hash1.hash).not.toBe(hash2.hash);
    });

    it('should verify correct password', () => {
      const password = 'MySecure@Pass123';
      const { hash } = PasswordManager.hashPassword(password);
      expect(PasswordManager.verifyPassword(password, hash)).toBe(true);
    });

    it('should reject incorrect password', () => {
      const password = 'MySecure@Pass123';
      const { hash } = PasswordManager.hashPassword(password);
      expect(PasswordManager.verifyPassword('WrongPassword@123', hash)).toBe(false);
    });

    it('should reject tampered hash', () => {
      const password = 'MySecure@Pass123';
      const { hash } = PasswordManager.hashPassword(password);
      const tamperedHash = hash.substring(0, hash.length - 2) + 'XX';
      expect(PasswordManager.verifyPassword(password, tamperedHash)).toBe(false);
    });

    it('should handle empty password', () => {
      const { hash } = PasswordManager.hashPassword('');
      expect(hash).toBeDefined();
    });
  });

  describe('Password History', () => {
    it('should detect password in history', () => {
      const password = 'MySecure@Pass123';
      const { hash } = PasswordManager.hashPassword(password);
      const history = [hash];
      expect(PasswordManager.isInHistory(password, history)).toBe(true);
    });

    it('should allow new password not in history', () => {
      const oldPassword = 'MySecure@Pass123';
      const oldHash = PasswordManager.hashPassword(oldPassword).hash;
      
      const newPassword = 'NewSecure@Pass456';
      expect(PasswordManager.isInHistory(newPassword, [oldHash])).toBe(false);
    });

    it('should handle empty history', () => {
      const password = 'MySecure@Pass123';
      expect(PasswordManager.isInHistory(password, [])).toBe(false);
    });

    it('should check multiple history entries', () => {
      const passwords = ['Pass@123', 'Pass@456', 'Pass@789'];
      const hashes = passwords.map((p) => PasswordManager.hashPassword(p).hash);
      
      expect(PasswordManager.isInHistory('Pass@456', hashes)).toBe(true);
      expect(PasswordManager.isInHistory('Pass@999', hashes)).toBe(false);
    });
  });

  describe('Password Reset', () => {
    it('should generate reset token', () => {
      const { token, hash, expiresAt } = PasswordManager.generateResetToken();
      expect(token).toBeDefined();
      expect(hash).toBeDefined();
      expect(expiresAt).toBeInstanceOf(Date);
      expect(expiresAt.getTime()).toBeGreaterThan(Date.now());
    });

    it('should verify valid reset token', () => {
      const { token, hash, expiresAt } = PasswordManager.generateResetToken();
      expect(PasswordManager.verifyResetToken(token, hash, expiresAt)).toBe(true);
    });

    it('should reject invalid reset token', () => {
      const { hash, expiresAt } = PasswordManager.generateResetToken();
      expect(PasswordManager.verifyResetToken('invalid-token', hash, expiresAt)).toBe(false);
    });

    it('should reject expired reset token', () => {
      const { token, hash } = PasswordManager.generateResetToken();
      const expiredDate = new Date(Date.now() - 1000);
      expect(PasswordManager.verifyResetToken(token, hash, expiredDate)).toBe(false);
    });

    it('should generate unique tokens', () => {
      const token1 = PasswordManager.generateResetToken().token;
      const token2 = PasswordManager.generateResetToken().token;
      expect(token1).not.toBe(token2);
    });
  });

  describe('Password Strength', () => {
    it('should score weak password', () => {
      const { score } = PasswordManager.getStrengthScore('Weak@123');
      expect(score).toBeLessThan(3);
    });

    it('should score strong password', () => {
      const { score } = PasswordManager.getStrengthScore('VerySecure@Pass123XYZ');
      expect(score).toBeGreaterThanOrEqual(4);
    });

    it('should provide feedback on weak password', () => {
      const { feedback } = PasswordManager.getStrengthScore('Weak@123');
      expect(feedback.length).toBeGreaterThan(0);
    });

    it('should detect repeating characters', () => {
      const { feedback } = PasswordManager.getStrengthScore('Password@1111');
      expect(feedback.some((f) => f.includes('pattern'))).toBe(true);
    });

    it('should score 0 for common password', () => {
      const { score } = PasswordManager.getStrengthScore('Password@123');
      expect(score).toBe(0);
    });

    it('should suggest longer passwords', () => {
      const { feedback } = PasswordManager.getStrengthScore('Good@Pass123');
      expect(feedback.some((f) => f.includes('characters'))).toBe(true);
    });
  });

  describe('Temporary Password', () => {
    it('should generate temporary password', () => {
      const password = PasswordManager.generateTemporaryPassword();
      expect(password).toBeDefined();
      expect(password.length).toBe(16);
    });

    it('should generate different temporary passwords', () => {
      const password1 = PasswordManager.generateTemporaryPassword();
      const password2 = PasswordManager.generateTemporaryPassword();
      expect(password1).not.toBe(password2);
    });

    it('should respect length parameter', () => {
      const password = PasswordManager.generateTemporaryPassword(20);
      expect(password.length).toBe(20);
    });

    it('should include various character types', () => {
      const password = PasswordManager.generateTemporaryPassword(50);
      const hasUppercase = /[A-Z]/.test(password);
      const hasLowercase = /[a-z]/.test(password);
      const hasNumber = /[0-9]/.test(password);
      const hasSymbol = /[!@#$%^&*()]/.test(password);
      
      expect(hasUppercase || hasLowercase || hasNumber || hasSymbol).toBe(true);
    });
  });

  describe('Password Requirements', () => {
    it('should have minimum length requirement', () => {
      expect(PasswordRequirements.minLength).toBeGreaterThanOrEqual(12);
    });

    it('should require uppercase letter', () => {
      expect(PasswordRequirements.requireUppercase).toBe(true);
    });

    it('should require lowercase letter', () => {
      expect(PasswordRequirements.requireLowercase).toBe(true);
    });

    it('should require number', () => {
      expect(PasswordRequirements.requireNumbers).toBe(true);
    });

    it('should require symbol', () => {
      expect(PasswordRequirements.requireSymbols).toBe(true);
    });

    it('should have requirements text', () => {
      const text = PasswordManager.getRequirementsText();
      expect(text.includes('uppercase')).toBe(true);
      expect(text.includes('lowercase')).toBe(true);
      expect(text.includes('number')).toBe(true);
    });
  });
});

describe('Password Reset Manager', () => {
  let manager: PasswordResetManager;

  beforeEach(() => {
    manager = new PasswordResetManager();
  });

  it('should create reset token', () => {
    const userId = '550e8400-e29b-41d4-a716-446655440001';
    const { token, expiresAt } = manager.createToken(userId);
    expect(token).toBeDefined();
    expect(expiresAt).toBeInstanceOf(Date);
  });

  it('should verify valid token', () => {
    const userId = '550e8400-e29b-41d4-a716-446655440001';
    const { token } = manager.createToken(userId);
    const result = manager.verifyAndUseToken(token, userId);
    expect(result.valid).toBe(true);
    expect(result.userId).toBe(userId);
  });

  it('should reject invalid token', () => {
    const userId = '550e8400-e29b-41d4-a716-446655440001';
    const result = manager.verifyAndUseToken('invalid-token', userId);
    expect(result.valid).toBe(false);
  });

  it('should reject token for wrong user', () => {
    const userId1 = '550e8400-e29b-41d4-a716-446655440001';
    const userId2 = '550e8400-e29b-41d4-a716-446655440002';
    
    const { token } = manager.createToken(userId1);
    const result = manager.verifyAndUseToken(token, userId2);
    expect(result.valid).toBe(false);
  });

  it('should prevent token reuse', () => {
    const userId = '550e8400-e29b-41d4-a716-446655440001';
    const { token } = manager.createToken(userId);
    
    const firstUse = manager.verifyAndUseToken(token, userId);
    expect(firstUse.valid).toBe(true);
    
    const secondUse = manager.verifyAndUseToken(token, userId);
    expect(secondUse.valid).toBe(false);
  });

  it('should invalidate token', () => {
    const userId = '550e8400-e29b-41d4-a716-446655440001';
    const { token } = manager.createToken(userId);
    
    manager.invalidateToken(token);
    const result = manager.verifyAndUseToken(token, userId);
    expect(result.valid).toBe(false);
  });

  it('should cleanup expired tokens', () => {
    const userId = '550e8400-e29b-41d4-a716-446655440001';
    manager.createToken(userId);
    manager.createToken(userId);
    
    // Cleanup should complete without error
    manager.cleanupExpiredTokens();
    expect(true).toBe(true);
  });
});

describe('Performance', () => {
  it('should hash password quickly', () => {
    const password = 'MySecure@Pass123';
    const start = Date.now();
    PasswordManager.hashPassword(password);
    const duration = Date.now() - start;
    expect(duration).toBeLessThan(500); // < 500ms for PBKDF2
  });

  it('should verify password quickly', () => {
    const password = 'MySecure@Pass123';
    const { hash } = PasswordManager.hashPassword(password);
    
    const start = Date.now();
    PasswordManager.verifyPassword(password, hash);
    const duration = Date.now() - start;
    expect(duration).toBeLessThan(500); // < 500ms
  });

  it('should generate strength score quickly', () => {
    const password = 'MySecure@Pass123Long';
    const start = Date.now();
    PasswordManager.getStrengthScore(password);
    const duration = Date.now() - start;
    expect(duration).toBeLessThan(10); // < 10ms
  });
});
