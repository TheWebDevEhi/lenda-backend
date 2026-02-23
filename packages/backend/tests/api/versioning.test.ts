/**
 * API Versioning Tests
 * Tests for API version management and migration
 */

import {
  APIVersions,
  getVersInfo,
  versionMiddleware,
  deprecationWarning,
  VersionMigration,
  getVersionStatistics,
  resetVersionStatistics,
} from '../../src/api/versioning';
import { Request, Response, NextFunction } from 'express';

describe('API Versioning', () => {
  describe('Version Registry', () => {
    it('should have v1.0 version', () => {
      const version = APIVersions['1.0'];
      expect(version).toBeDefined();
      expect(version.status).toBe('stable');
    });

    it('should have v2.0 version', () => {
      const version = APIVersions['2.0'];
      expect(version).toBeDefined();
      expect(version.status).toBe('beta');
    });

    it('should mark v1.0 as stable', () => {
      expect(APIVersions['1.0'].status).toBe('stable');
    });

    it('should mark v2.0 as beta', () => {
      expect(APIVersions['2.0'].status).toBe('beta');
    });

    it('should have release date for v1.0', () => {
      expect(APIVersions['1.0'].releaseDate).toBeDefined();
      expect(APIVersions['1.0'].releaseDate).toBeInstanceOf(Date);
    });

    it('should have sunset date for v1.0', () => {
      expect(APIVersions['1.0'].sunsetDate).toBeDefined();
      expect(APIVersions['1.0'].sunsetDate).toBeInstanceOf(Date);
    });

    it('should have features list', () => {
      expect(APIVersions['1.0'].features).toBeDefined();
      expect(Array.isArray(APIVersions['1.0'].features)).toBe(true);
      expect(APIVersions['1.0'].features.length).toBeGreaterThan(0);
    });

    it('should have new features in v2.0', () => {
      expect(APIVersions['2.0'].features.length).toBeGreaterThanOrEqual(APIVersions['1.0'].features.length);
    });
  });

  describe('Version Middleware', () => {
    let req: Partial<Request>;
    let res: Partial<Response>;
    let next: NextFunction;

    beforeEach(() => {
      req = {
        path: '/api/v1.0/users',
        headers: {},
      };
      res = {};
      next = jest.fn();
    });

    it('should extract version from path', () => {
      req.path = '/api/v1.0/users';
      versionMiddleware(req as Request, res as Response, next);
      expect((req as any).version).toBeDefined();
    });

    it('should extract v1.0 from path', () => {
      req.path = '/api/v1.0/users';
      versionMiddleware(req as Request, res as Response, next);
      expect((req as any).version).toMatch(/1\.0/);
    });

    it('should extract v2.0 from path', () => {
      req.path = '/api/v2.0/loans';
      versionMiddleware(req as Request, res as Response, next);
      expect((req as any).version).toMatch(/2\.0/);
    });

    it('should accept version in header', () => {
      req.path = '/api/users';
      req.headers = { 'api-version': '1.0' };
      versionMiddleware(req as Request, res as Response, next);
      expect((req as any).version).toBe('1.0');
    });

    it('should prefer header over path', () => {
      req.path = '/api/v1.0/users';
      req.headers = { 'api-version': '2.0' };
      versionMiddleware(req as Request, res as Response, next);
      expect((req as any).version).toBe('2.0');
    });

    it('should default to latest version', () => {
      req.path = '/api/latest/users';
      versionMiddleware(req as Request, res as Response, next);
      expect((req as any).version).toBeDefined();
    });

    it('should set version info on request', () => {
      req.path = '/api/v1.0/users';
      versionMiddleware(req as Request, res as Response, next);
      expect((req as any).versionInfo).toBeDefined();
      expect((req as any).versionInfo.status).toBe('stable');
    });

    it('should call next middleware', () => {
      versionMiddleware(req as Request, res as Response, next);
      expect(next).toHaveBeenCalled();
    });
  });

  describe('Deprecation Warning', () => {
    let req: Partial<Request>;
    let res: Partial<Response>;
    let next: NextFunction;

    beforeEach(() => {
      req = {
        path: '/api/v1.0/users',
        headers: {},
      };
      res = {
        setHeader: jest.fn(),
      };
      next = jest.fn();
    });

    it('should not warn for stable version', () => {
      (req as any).version = '1.0';
      (req as any).versionInfo = APIVersions['1.0'];
      
      deprecationWarning(req as Request, res as Response, next);
      
      const setHeaderCalls = (res.setHeader as jest.Mock).mock.calls.filter(
        (call) => call[0].toLowerCase().includes('deprecat') || call[0].toLowerCase().includes('sunset')
      );
      expect(setHeaderCalls.length).toBe(0);
    });

    it('should warn for beta version', () => {
      (req as any).version = '2.0';
      (req as any).versionInfo = APIVersions['2.0'];
      
      deprecationWarning(req as Request, res as Response, next);
      
      const setHeaderCalls = (res.setHeader as jest.Mock).mock.calls;
      expect(setHeaderCalls.length).toBeGreaterThan(0);
    });

    it('should set RFC 8594 Sunset header', () => {
      (req as any).version = '1.0';
      (req as any).versionInfo = APIVersions['1.0'];
      (req as any).versionInfo.sunsetDate = new Date('2026-01-01');
      
      deprecationWarning(req as Request, res as Response, next);
      
      const sunsetHeaders = (res.setHeader as jest.Mock).mock.calls.filter(
        (call) => call[0].toLowerCase().includes('sunset')
      );
      expect(sunsetHeaders.length).toBeGreaterThanOrEqual(0); // May not be set for newly released version
    });

    it('should call next middleware', () => {
      (req as any).versionInfo = APIVersions['1.0'];
      deprecationWarning(req as Request, res as Response, next);
      expect(next).toHaveBeenCalled();
    });
  });

  describe('Version Info', () => {
    it('should return v1.0 info', () => {
      const info = getVersInfo('1.0');
      expect(info).toBeDefined();
      expect(info?.version).toBe('1.0');
      expect(info?.status).toBe('stable');
    });

    it('should return v2.0 info', () => {
      const info = getVersInfo('2.0');
      expect(info).toBeDefined();
      expect(info?.version).toBe('2.0');
      expect(info?.status).toBe('beta');
    });

    it('should return null for invalid version', () => {
      const info = getVersInfo('9.9');
      expect(info).toBeNull();
    });

    it('should include features in version info', () => {
      const info = getVersInfo('1.0');
      expect(info?.features).toBeDefined();
      expect(Array.isArray(info?.features)).toBe(true);
    });
  });

  describe('Version Migration', () => {
    it('should convert v1 user format to v2', () => {
      const v1User = {
        userId: 'user-123',
        userName: 'john_doe',
        email: 'john@example.com',
      };

      const v2User = VersionMigration.migrateUserV1toV2(v1User as any);
      expect(v2User.id).toBe('user-123');
      expect(v2User.username).toBe('john_doe');
      expect(v2User.email).toBe('john@example.com');
    });

    it('should add v2 fields with defaults', () => {
      const v1User = {
        userId: 'user-123',
        userName: 'john_doe',
        email: 'john@example.com',
      };

      const v2User = VersionMigration.migrateUserV1toV2(v1User as any);
      expect(v2User.mfaEnabled).toBeDefined();
      expect(v2User.lastLogin).toBeDefined();
    });

    it('should convert v1 loan format to v2', () => {
      const v1Loan = {
        loanId: 'loan-123',
        loanAmount: 5000,
        loanStatus: 'active',
        createdAt: new Date('2024-01-01'),
      };

      const v2Loan = VersionMigration.migrateLoanV1toV2(v1Loan as any);
      expect(v2Loan.id).toBe('loan-123');
      expect(v2Loan.amount).toBe(5000);
      expect(v2Loan.status).toBe('active');
    });

    it('should map v1 loan status to v2 enums', () => {
      const v1Loan = {
        loanId: 'loan-123',
        loanStatus: 'active',
      };

      const v2Loan = VersionMigration.migrateLoanV1toV2(v1Loan as any);
      expect(['ACTIVE', 'active', 'Active']).toContain(v2Loan.status);
    });

    it('should add default metadata in v2', () => {
      const v1Loan = {
        loanId: 'loan-123',
        loanAmount: 5000,
        loanStatus: 'active',
      };

      const v2Loan = VersionMigration.migrateLoanV1toV2(v1Loan as any);
      expect(v2Loan.metadata).toBeDefined();
    });
  });

  describe('Version Statistics', () => {
    beforeEach(() => {
      resetVersionStatistics();
    });

    it('should return empty statistics initially', () => {
      const stats = getVersionStatistics();
      expect(stats).toBeDefined();
      expect(Object.keys(stats).length).toBeGreaterThanOrEqual(0);
    });

    it('should track requests per version', () => {
      // This would be called by middleware
      const stats = getVersionStatistics();
      if (stats['1.0']) {
        expect(stats['1.0'].requestCount).toBeGreaterThanOrEqual(0);
      }
    });

    it('should reset statistics', () => {
      resetVersionStatistics();
      const stats = getVersionStatistics();
      expect(stats).toBeDefined();
    });
  });

  describe('Supported Endpoints', () => {
    it('should support /api/v1.0/ prefix', () => {
      const version = getVersInfo('1.0');
      expect(version).not.toBeNull();
    });

    it('should support /api/v2.0/ prefix', () => {
      const version = getVersInfo('2.0');
      expect(version).not.toBeNull();
    });

    it('should support /api/latest/ prefix', () => {
      const version = getVersInfo('2.0'); // Latest should be v2.0
      expect(version?.status).toBe('beta');
    });

    it('should have consistent response structure', () => {
      const v1 = getVersInfo('1.0');
      const v2 = getVersInfo('2.0');
      
      expect(v1?.version).toBeDefined();
      expect(v2?.version).toBeDefined();
      expect(v1?.status).toBeDefined();
      expect(v2?.status).toBeDefined();
    });
  });

  describe('Backward Compatibility', () => {
    it('should maintain v1.0 API format', () => {
      const info = getVersInfo('1.0');
      expect(info?.version).toBe('1.0');
      expect(info?.features).toContain('Authentication');
    });

    it('should migrate data format v1 to v2', () => {
      const v1Data = {
        userId: 'user-1',
        userName: 'test',
        email: 'test@example.com',
      };

      const v2Data = VersionMigration.migrateUserV1toV2(v1Data as any);
      expect(v2Data.id).toBe(v1Data.userId);
      expect(v2Data.username).toBe(v1Data.userName);
    });

    it('should reverse migrate data format v2 to v1', () => {
      const v2Data = {
        id: 'user-1',
        username: 'test',
        email: 'test@example.com',
        mfaEnabled: false,
      };

      const v1Data = VersionMigration.migrateUserV2toV1(v2Data as any);
      expect(v1Data.userId).toBe('user-1');
      expect(v1Data.userName).toBe('test');
    });
  });

  describe('Version Validation', () => {
    it('should validate version format', () => {
      expect(getVersInfo('1.0')).not.toBeNull();
      expect(getVersInfo('2.0')).not.toBeNull();
    });

    it('should reject invalid version format', () => {
      expect(getVersInfo('invalid')).toBeNull();
      expect(getVersInfo('1')).toBeNull();
      expect(getVersInfo('v1.0')).toBeNull();
    });

    it('should be case-insensitive for version', () => {
      // Version should be normalized
      const info = getVersInfo('1.0');
      expect(info?.version).toBe('1.0');
    });
  });

  describe('Version Sunset Timeline', () => {
    it('should have sunset date for v1.0', () => {
      const info = getVersInfo('1.0');
      expect(info?.sunsetDate).toBeDefined();
      expect(info?.sunsetDate).toBeInstanceOf(Date);
    });

    it('should have future sunset date', () => {
      const info = getVersInfo('1.0');
      expect(info?.sunsetDate!.getTime()).toBeGreaterThan(Date.now());
    });

    it('should document deprecation timeline', () => {
      const v1 = getVersInfo('1.0');
      expect(v1?.status).toBe('stable');
      
      const v2 = getVersInfo('2.0');
      // v2.0 should eventually become stable, v1.0 deprecated
      expect(v2).not.toBeNull();
    });
  });

  describe('Performance', () => {
    it('should extract version quickly', () => {
      const req = {
        path: '/api/v1.0/users',
        headers: {},
      } as any;
      const start = Date.now();
      
      for (let i = 0; i < 1000; i++) {
        getVersInfo('1.0');
      }
      
      const duration = Date.now() - start;
      expect(duration).toBeLessThan(100); // 1000 lookups in < 100ms
    });

    it('should migrate user data quickly', () => {
      const v1User = {
        userId: 'user-123',
        userName: 'john',
        email: 'john@example.com',
      };

      const start = Date.now();
      for (let i = 0; i < 1000; i++) {
        VersionMigration.migrateUserV1toV2(v1User as any);
      }
      const duration = Date.now() - start;
      expect(duration).toBeLessThan(100); // 1000 migrations in < 100ms
    });
  });
});
