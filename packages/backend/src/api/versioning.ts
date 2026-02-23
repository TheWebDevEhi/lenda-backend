/**
 * API Versioning Module
 * Support for multiple API versions
 */

import { Request, Response, NextFunction, Router } from 'express';
import { Logger } from '../utils/logger';

const logger = new Logger('APIVersioning');

/**
 * API Version Info
 */
export interface APIVersion {
  version: string;
  status: 'stable' | 'beta' | 'deprecated';
  releaseDate: Date;
  sunsetDate?: Date;
  breaking: string[];
  deprecated: string[];
  features: string[];
}

/**
 * Supported API Versions
 */
export const APIVersions: Record<string, APIVersion> = {
  'v1.0': {
    version: 'v1.0',
    status: 'stable',
    releaseDate: new Date('2026-02-23'),
    breaking: [],
    deprecated: [],
    features: [
      'REST API endpoints',
      'JWT authentication',
      'Vault management',
      'Loan issuance',
      'Collateral management',
      'Admin operations',
      'Rate limiting',
      'Input validation',
    ],
  },
  'v2.0': {
    version: 'v2.0',
    status: 'beta',
    releaseDate: new Date('2026-06-01'),
    features: [
      'All v1.0 features',
      'Multi-Factor Authentication',
      'WebSocket support',
      'Webhook integrations',
      'GraphQL API',
      'OAuth2/OIDC',
      'Improved performance',
    ],
    breaking: [
      'Changed response format for some endpoints',
      'Updated authentication headers',
    ],
    deprecated: [],
  },
};

/**
 * API Version Middleware
 */
export function versionMiddleware(req: Request, res: Response, next: NextFunction): void {
  // Extract version from URL path or header
  const pathVersion = req.path.match(/^\/api\/(v\d+\.\d+)\//)?.[1];
  const headerVersion = req.headers['api-version'] as string;
  const version = pathVersion || headerVersion || 'v1.0';

  // Validate version
  if (!APIVersions[version]) {
    res.status(400).json({
      error: `API version ${version} not found`,
      code: 'INVALID_API_VERSION',
      statusCode: 400,
      supportedVersions: Object.keys(APIVersions),
    });
    return;
  }

  // Attach version info to request
  (req as any).apiVersion = version;
  (req as any).versionInfo = APIVersions[version];

  // Add deprecation warning headers
  if (APIVersions[version].status === 'deprecated') {
    res.set('Deprecation', 'true');
    if (APIVersions[version].sunsetDate) {
      res.set('Sunset', APIVersions[version].sunsetDate!.toUTCString());
    }
    res.set('Warning', '299 - API version is deprecated');
  }

  // Add version info headers
  res.set('API-Version', version);
  res.set('API-Status', APIVersions[version].status);

  next();
}

/**
 * Version-specific error handler
 */
export function versionedErrorHandler(err: any, req: Request, res: Response, next: NextFunction): void {
  const version = (req as any).apiVersion || 'v1.0';

  // Format error based on API version
  if (version === 'v1.0') {
    // v1.0 error format
    res.status(err.statusCode || 500).json({
      error: err.message,
      code: err.code || 'INTERNAL_ERROR',
      statusCode: err.statusCode || 500,
      timestamp: new Date().toISOString(),
    });
  } else if (version === 'v2.0') {
    // v2.0 error format (improved)
    res.status(err.statusCode || 500).json({
      error: {
        code: err.code || 'INTERNAL_ERROR',
        message: err.message,
        details: err.details || {},
      },
      statusCode: err.statusCode || 500,
      requestId: (req as any).requestId,
      timestamp: new Date().toISOString(),
    });
  }
}

/**
 * Create version-specific router
 */
export function createVersionedRouter(version: string): Router {
  const router = Router();

  // Attach version to all routes
  router.use((req: Request, res: Response, next: NextFunction) => {
    (req as any).apiVersion = version;
    (req as any).versionInfo = APIVersions[version];
    next();
  });

  return router;
}

/**
 * Version deprecation warning middleware
 */
export function deprecationWarning(version: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const versionInfo = APIVersions[version];

    if (versionInfo.status === 'deprecated') {
      logger.warn(`Deprecated API version ${version} used by ${req.ip}`, {
        endpoint: req.path,
        method: req.method,
        userAgent: req.get('user-agent'),
      });

      res.set('warning', `299 - "API version ${version} is deprecated"`);

      if (versionInfo.sunsetDate) {
        const daysUntilSunset = Math.ceil(
          (versionInfo.sunsetDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)
        );
        res.set(
          'Sunset',
          `${versionInfo.sunsetDate.toUTCString()}; rel="sunset-date"; days="${daysUntilSunset}"`
        );
      }
    }

    next();
  };
}

/**
 * Version compatibility check
 */
export function checkVersionCompatibility(requiredVersion: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const currentVersion = (req as any).apiVersion;

    if (currentVersion !== requiredVersion && APIVersions[requiredVersion]) {
      res.status(400).json({
        error: `This endpoint requires API version ${requiredVersion}`,
        code: 'INCOMPATIBLE_API_VERSION',
        statusCode: 400,
        currentVersion,
        requiredVersion,
      });
      return;
    }

    next();
  };
}

/**
 * Get version information endpoint
 */
export function getVersionInfo(req: Request, res: Response): void {
  const version = (req as any).apiVersion || 'v1.0';
  const versionInfo = APIVersions[version];

  res.json({
    currentVersion: version,
    ...versionInfo,
    allVersions: Object.entries(APIVersions).map(([key, value]) => ({
      version: key,
      status: value.status,
      releaseDate: value.releaseDate,
      sunsetDate: value.sunsetDate,
    })),
    changelog: {
      v2_0: 'Added MFA, WebSocket, OAuth2, GraphQL support',
      v1_0: 'Initial stable release',
    },
    migrationGuide: '/docs/v1-to-v2-migration',
  });
}

/**
 * API Version Statistics
 */
export class VersionStatistics {
  private stats: Map<string, { requests: number; errors: number; avgResponseTime: number }> = new Map();

  /**
   * Record request
   */
  recordRequest(version: string, responseTime: number, isError: boolean = false): void {
    if (!this.stats.has(version)) {
      this.stats.set(version, { requests: 0, errors: 0, avgResponseTime: 0 });
    }

    const stat = this.stats.get(version)!;
    const oldAvg = stat.avgResponseTime * stat.requests;
    stat.requests++;
    stat.avgResponseTime = (oldAvg + responseTime) / stat.requests;

    if (isError) {
      stat.errors++;
    }
  }

  /**
   * Get statistics
   */
  getStatistics(): Record<string, any> {
    const result: Record<string, any> = {};

    this.stats.forEach((stat, version) => {
      result[version] = {
        requests: stat.requests,
        errors: stat.errors,
        errorRate: stat.requests > 0 ? ((stat.errors / stat.requests) * 100).toFixed(2) + '%' : '0%',
        avgResponseTime: Math.round(stat.avgResponseTime) + 'ms',
      };
    });

    return result;
  }

  /**
   * Reset statistics
   */
  reset(): void {
    this.stats.clear();
  }
}

export const versionStatistics = new VersionStatistics();

/**
 * Version tracking middleware
 */
export function versionTrackingMiddleware(req: Request, res: Response, next: NextFunction): void {
  const startTime = Date.now();
  const version = (req as any).apiVersion || 'v1.0';

  // Capture original end
  const originalEnd = res.end.bind(res);

  res.end = function (...args: any[]) {
    const responseTime = Date.now() - startTime;
    const isError = res.statusCode >= 400;

    versionStatistics.recordRequest(version, responseTime, isError);

    return originalEnd.apply(res, args);
  } as any;

  next();
}

/**
 * Version migration helper
 */
export const VersionMigration = {
  /**
   * Migrate v1.0 request to v2.0 format
   */
  migrateRequestV1toV2: (body: any): any => {
    // Example: Update authentication format
    if (body.auth) {
      body.authorization = body.auth;
      delete body.auth;
    }

    return body;
  },

  /**
   * Migrate v1.0 response to v2.0 format
   */
  migrateResponseV1toV2: (data: any): any => {
    // Example: Improve error format
    if (data.error && typeof data.error === 'string') {
      data.error = {
        code: 'UNKNOWN_ERROR',
        message: data.error,
      };
    }

    return data;
  },

  /**
   * Get migration notes for version
   */
  getMigrationNotes: (fromVersion: string, toVersion: string): string[] => {
    if (fromVersion === '1.0' && toVersion === '2.0') {
      return [
        'Update authentication headers from "auth" to "Authorization"',
        'Update error handling to use new error format',
        'Enable new features like MFA, WebSocket, OAuth2',
        'Update webhook payload format',
        'Migrate to new response envelopes',
      ];
    }

    return [];
  },
};
