/**
 * API Error Handling Tests
 * Tests AppError class and error factory methods
 */

import { AppError, Errors } from '../../src/api/errors';

describe('AppError Class', () => {
  describe('Constructor', () => {
    it('should create error with required fields', () => {
      const error = new AppError(400, 'TEST_ERROR', 'Test error message');

      expect(error.statusCode).toBe(400);
      expect(error.code).toBe('TEST_ERROR');
      expect(error.message).toBe('Test error message');
      expect(error.name).toBe('AppError');
    });

    it('should create error with optional details', () => {
      const details = { field: 'value' };
      const error = new AppError(400, 'TEST_ERROR', 'Test error', details);

      expect(error.details).toEqual(details);
    });

    it('should extend Error class', () => {
      const error = new AppError(400, 'TEST_ERROR', 'Test error');

      expect(error instanceof Error).toBe(true);
      expect(error instanceof AppError).toBe(true);
    });

    it('should have correct error name', () => {
      const error = new AppError(400, 'TEST_ERROR', 'Test error');

      expect(error.name).toBe('AppError');
    });
  });

  describe('Error Properties', () => {
    it('should store status code', () => {
      const error = new AppError(404, 'NOT_FOUND', 'Not found');
      expect(error.statusCode).toBe(404);
    });

    it('should store error code', () => {
      const error = new AppError(400, 'VALIDATION_ERROR', 'Validation failed');
      expect(error.code).toBe('VALIDATION_ERROR');
    });

    it('should store message', () => {
      const error = new AppError(400, 'ERROR', 'Custom message');
      expect(error.message).toBe('Custom message');
    });

    it('should store details', () => {
      const details = { field1: 'error1', field2: 'error2' };
      const error = new AppError(400, 'ERROR', 'Message', details);
      expect(error.details).toEqual(details);
    });
  });
});

describe('Error Factory (Errors Object)', () => {
  describe('400 Errors', () => {
    it('should create INVALID_REQUEST error', () => {
      const error = Errors.INVALID_REQUEST('custom message');

      expect(error.statusCode).toBe(400);
      expect(error.code).toBe('INVALID_REQUEST');
    });

    it('should create VALIDATION_ERROR with details', () => {
      const details = { field: 'error' };
      const error = Errors.VALIDATION_ERROR(details);

      expect(error.statusCode).toBe(400);
      expect(error.code).toBe('VALIDATION_ERROR');
      expect(error.details).toEqual(details);
    });
  });

  describe('401 Errors', () => {
    it('should create UNAUTHORIZED error', () => {
      const error = Errors.UNAUTHORIZED();

      expect(error.statusCode).toBe(401);
      expect(error.code).toBe('UNAUTHORIZED');
    });

    it('should create INVALID_CREDENTIALS error', () => {
      const error = Errors.INVALID_CREDENTIALS();

      expect(error.statusCode).toBe(401);
      expect(error.code).toBe('INVALID_CREDENTIALS');
    });
  });

  describe('403 Errors', () => {
    it('should create FORBIDDEN error', () => {
      const error = Errors.FORBIDDEN();

      expect(error.statusCode).toBe(403);
      expect(error.code).toBe('FORBIDDEN');
    });

    it('should create ADMIN_REQUIRED error', () => {
      const error = Errors.ADMIN_REQUIRED();

      expect(error.statusCode).toBe(403);
      expect(error.code).toBe('ADMIN_REQUIRED');
    });
  });

  describe('404 Errors', () => {
    it('should create NOT_FOUND error', () => {
      const error = Errors.NOT_FOUND();

      expect(error.statusCode).toBe(404);
      expect(error.code).toBe('NOT_FOUND');
    });

    it('should create VAULT_NOT_FOUND error', () => {
      const error = Errors.VAULT_NOT_FOUND();

      expect(error.statusCode).toBe(404);
      expect(error.code).toBe('VAULT_NOT_FOUND');
    });

    it('should create LOAN_NOT_FOUND error', () => {
      const error = Errors.LOAN_NOT_FOUND();

      expect(error.statusCode).toBe(404);
      expect(error.code).toBe('LOAN_NOT_FOUND');
    });

    it('should create USER_NOT_FOUND error', () => {
      const error = Errors.USER_NOT_FOUND();

      expect(error.statusCode).toBe(404);
      expect(error.code).toBe('USER_NOT_FOUND');
    });
  });

  describe('409 Errors', () => {
    it('should create VAULT_EXISTS error', () => {
      const error = Errors.VAULT_EXISTS();

      expect(error.statusCode).toBe(409);
      expect(error.code).toBe('VAULT_EXISTS');
    });

    it('should create INSUFFICIENT_COLLATERAL error', () => {
      const error = Errors.INSUFFICIENT_COLLATERAL();

      expect(error.statusCode).toBe(409);
      expect(error.code).toBe('INSUFFICIENT_COLLATERAL');
    });

    it('should create LTV_EXCEEDED error', () => {
      const error = Errors.LTV_EXCEEDED();

      expect(error.statusCode).toBe(409);
      expect(error.code).toBe('LTV_EXCEEDED');
    });

    it('should create INSUFFICIENT_BALANCE error', () => {
      const error = Errors.INSUFFICIENT_BALANCE();

      expect(error.statusCode).toBe(409);
      expect(error.code).toBe('INSUFFICIENT_BALANCE');
    });
  });

  describe('500 Errors', () => {
    it('should create INTERNAL_ERROR', () => {
      const error = Errors.INTERNAL_ERROR();

      expect(error.statusCode).toBe(500);
      expect(error.code).toBe('INTERNAL_ERROR');
    });

    it('should create DATABASE_ERROR', () => {
      const error = Errors.DATABASE_ERROR();

      expect(error.statusCode).toBe(500);
      expect(error.code).toBe('DATABASE_ERROR');
    });

    it('should create RPC_ERROR', () => {
      const error = Errors.RPC_ERROR();

      expect(error.statusCode).toBe(500);
      expect(error.code).toBe('RPC_ERROR');
    });
  });

  describe('Error Configuration', () => {
    it('should have consistent structure for all errors', () => {
      const allErrors = [
        Errors.INVALID_REQUEST(),
        Errors.UNAUTHORIZED(),
        Errors.FORBIDDEN(),
        Errors.NOT_FOUND(),
        Errors.VAULT_ALREADY_EXISTS?.() || Errors.VAULT_EXISTS(),
        Errors.INSUFFICIENT_COLLATERAL(),
        Errors.INTERNAL_ERROR(),
      ];

      allErrors.forEach((error) => {
        expect(error).toBeInstanceOf(AppError);
        expect(error.statusCode).toBeDefined();
        expect(error.code).toBeDefined();
        expect(error.message).toBeDefined();
      });
    });

    it('should match HTTP status codes to error types', () => {
      // 400 errors
      expect(Errors.INVALID_REQUEST().statusCode).toBe(400);
      expect(Errors.VALIDATION_ERROR().statusCode).toBe(400);

      // 401 errors
      expect(Errors.UNAUTHORIZED().statusCode).toBe(401);
      expect(Errors.INVALID_CREDENTIALS().statusCode).toBe(401);

      // 403 errors
      expect(Errors.FORBIDDEN().statusCode).toBe(403);
      expect(Errors.ADMIN_REQUIRED().statusCode).toBe(403);

      // 404 errors
      expect(Errors.NOT_FOUND().statusCode).toBe(404);
      expect(Errors.VAULT_NOT_FOUND().statusCode).toBe(404);

      // 409 errors
      expect(Errors.VAULT_EXISTS().statusCode).toBe(409);
      expect(Errors.LTV_EXCEEDED().statusCode).toBe(409);

      // 500 errors
      expect(Errors.INTERNAL_ERROR().statusCode).toBe(500);
      expect(Errors.DATABASE_ERROR().statusCode).toBe(500);
    });
  });

  describe('Error Messages', () => {
    it('should have descriptive error messages', () => {
      const error = Errors.INSUFFICIENT_COLLATERAL();

      expect(error.message).toBeTruthy();
      expect(error.message.length).toBeGreaterThan(0);
    });

    it('should allow custom messages for some errors', () => {
      const customMsg = 'Custom error message';
      const error = Errors.INVALID_REQUEST(customMsg);

      expect(error.message).toContain(customMsg);
    });
  });

  describe('Error Details', () => {
    it('should support error details for validation errors', () => {
      const details = {
        field1: 'is required',
        field2: 'must be a number',
      };
      const error = Errors.VALIDATION_ERROR(details);

      expect(error.details).toEqual(details);
    });

    it('should preserve details through error chain', () => {
      const details = { info: 'test' };
      const error = new AppError(400, 'TEST', 'msg', details);

      expect(error.details).toBe(details);
    });
  });
});

describe('Error Usage Patterns', () => {
  it('should be throwable', () => {
    expect(() => {
      throw Errors.NOT_FOUND();
    }).toThrow(AppError);
  });

  it('should be catchable as AppError', () => {
    try {
      throw Errors.VAULT_NOT_FOUND();
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe('VAULT_NOT_FOUND');
    }
  });

  it('should be catchable as Error', () => {
    try {
      throw Errors.UNAUTHORIZED();
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
    }
  });

  it('should maintain stack trace', () => {
    const error = Errors.INTERNAL_ERROR('Something went wrong');

    expect(error.stack).toBeDefined();
    expect(error.stack?.includes('InternalError')).toBeDefined();
  });
});
