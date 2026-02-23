/**
 * Security Audit Module
 * Provides security hardening utilities and audit logging
 */

import { Logger } from '../utils/logger';
import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';

const logger = new Logger('SecurityAudit');

/**
 * Security Event Types
 */
export enum SecurityEventType {
  // Authentication events
  LOGIN_SUCCESS = 'LOGIN_SUCCESS',
  LOGIN_FAILURE = 'LOGIN_FAILURE',
  TOKEN_GENERATED = 'TOKEN_GENERATED',
  TOKEN_VALIDATED = 'TOKEN_VALIDATED',
  TOKEN_EXPIRED = 'TOKEN_EXPIRED',
  TOKEN_INVALID = 'TOKEN_INVALID',

  // Authorization events
  UNAUTHORIZED_ACCESS = 'UNAUTHORIZED_ACCESS',
  PERMISSION_DENIED = 'PERMISSION_DENIED',
  ADMIN_ACTION = 'ADMIN_ACTION',

  // Input validation events
  INVALID_INPUT = 'INVALID_INPUT',
  SQL_INJECTION_ATTEMPT = 'SQL_INJECTION_ATTEMPT',
  XSS_ATTEMPT = 'XSS_ATTEMPT',

  // Rate limiting
  RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',
  RATE_LIMIT_RESET = 'RATE_LIMIT_RESET',

  // Suspicious activity
  SUSPICIOUS_ACTIVITY = 'SUSPICIOUS_ACTIVITY',
  MULTIPLE_FAILED_LOGINS = 'MULTIPLE_FAILED_LOGINS',
  ACCOUNT_LOCKOUT = 'ACCOUNT_LOCKOUT',
}

/**
 * Security Audit Event
 */
export interface SecurityAuditEvent {
  timestamp: Date;
  type: SecurityEventType;
  userId?: string;
  ipAddress?: string;
  userAgent?: string;
  endpoint?: string;
  method?: string;
  details?: Record<string, any>;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
}

/**
 * Security Audit Logger
 */
export class SecurityAuditor {
  private events: SecurityAuditEvent[] = [];
  private readonly maxEvents = 10000; // Prevent excessive memory usage

  /**
   * Log security event
   */
  logEvent(event: Omit<SecurityAuditEvent, 'timestamp'>): void {
    const auditEvent: SecurityAuditEvent = {
      ...event,
      timestamp: new Date(),
    };

    this.events.push(auditEvent);

    // Log based on severity
    switch (auditEvent.severity) {
      case 'CRITICAL':
      case 'HIGH':
        logger.error(`Security Event: ${auditEvent.type}`, {
          ...auditEvent,
          timestamp: auditEvent.timestamp.toISOString(),
        });
        break;
      case 'MEDIUM':
        logger.warn(`Security Event: ${auditEvent.type}`, {
          ...auditEvent,
          timestamp: auditEvent.timestamp.toISOString(),
        });
        break;
      case 'LOW':
        logger.info(`Security Event: ${auditEvent.type}`, {
          ...auditEvent,
          timestamp: auditEvent.timestamp.toISOString(),
        });
        break;
    }

    // Maintain event limit
    if (this.events.length > this.maxEvents) {
      this.events = this.events.slice(-this.maxEvents);
    }
  }

  /**
   * Get events for user
   */
  getEventsForUser(userId: string, hours: number = 24): SecurityAuditEvent[] {
    const timeLimit = new Date(Date.now() - hours * 60 * 60 * 1000);
    return this.events.filter((e) => e.userId === userId && e.timestamp > timeLimit);
  }

  /**
   * Get events for endpoint
   */
  getEventsForEndpoint(endpoint: string, hours: number = 24): SecurityAuditEvent[] {
    const timeLimit = new Date(Date.now() - hours * 60 * 60 * 1000);
    return this.events.filter((e) => e.endpoint === endpoint && e.timestamp > timeLimit);
  }

  /**
   * Create suspicious activity report
   */
  getSuspiciousActivityReport(): {
    failedLogins: Record<string, number>;
    rateLimitViolations: Record<string, number>;
    injectionAttempts: SecurityAuditEvent[];
  } {
    return {
      failedLogins: this.countEventsByUser('LOGIN_FAILURE'),
      rateLimitViolations: this.countEventsByEndpoint('RATE_LIMIT_EXCEEDED'),
      injectionAttempts: this.events.filter(
        (e) => e.type === 'SQL_INJECTION_ATTEMPT' || e.type === 'XSS_ATTEMPT'
      ),
    };
  }

  private countEventsByUser(type: string): Record<string, number> {
    const counts: Record<string, number> = {};
    this.events
      .filter((e) => e.type.toString() === type)
      .forEach((e) => {
        if (e.userId) {
          counts[e.userId] = (counts[e.userId] || 0) + 1;
        }
      });
    return counts;
  }

  private countEventsByEndpoint(type: string): Record<string, number> {
    const counts: Record<string, number> = {};
    this.events
      .filter((e) => e.type.toString() === type)
      .forEach((e) => {
        if (e.endpoint) {
          counts[e.endpoint] = (counts[e.endpoint] || 0) + 1;
        }
      });
    return counts;
  }
}

/**
 * Global auditor instance
 */
export const auditor = new SecurityAuditor();

/**
 * Middleware: Audit request/response
 */
export function auditMiddleware(req: Request, res: Response, next: NextFunction): void {
  const startTime = Date.now();
  const ipAddress = req.ip || req.socket.remoteAddress;
  const userAgent = req.get('user-agent');

  // Capture original end function
  const originalEnd = res.end.bind(res);

  // Override res.end to audit after response
  res.end = function (...args: any[]) {
    const duration = Date.now() - startTime;

    // Log response
    logger.info(`${req.method} ${req.path} - ${res.statusCode} (${duration}ms)`, {
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      duration,
      ipAddress,
    });

    // Mark suspicious responses
    if (res.statusCode === 401 || res.statusCode === 403) {
      auditor.logEvent({
        type: res.statusCode === 401 ? SecurityEventType.UNAUTHORIZED_ACCESS : SecurityEventType.PERMISSION_DENIED,
        userId: (req as any).user?.userId,
        ipAddress,
        userAgent,
        endpoint: req.path,
        method: req.method,
        severity: 'MEDIUM',
      });
    }

    return originalEnd.apply(res, args);
  } as any;

  next();
}

/**
 * Detect potential SQL injection
 */
export function detectSQLInjection(input: string): boolean {
  const sqlPatterns = [
    /(\b)(UNION|SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|EXEC|EXECUTE|SCRIPT)(\b)/gi,
    /(' OR '1'='1)/gi,
    /(--)|(\;)/gi,
    /(\*|%)/gi,
  ];

  return sqlPatterns.some((pattern) => pattern.test(input));
}

/**
 * Detect potential XSS
 */
export function detectXSS(input: string): boolean {
  const xssPatterns = [
    /<script[^>]*>[\s\S]*?<\/script>/gi,
    /on\w+\s*=/gi,
    /<iframe/gi,
    /<object/gi,
    /<embed/gi,
    /javascript:/gi,
    /vbscript:/gi,
  ];

  return xssPatterns.some((pattern) => pattern.test(input));
}

/**
 * Sanitize user input
 */
export function sanitizeInput(input: string): string {
  return input
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');
}

/**
 * Generate CSRF token
 */
export function generateCSRFToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Validate CSRF token
 */
export function validateCSRFToken(token: string, sessionToken: string): boolean {
  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(sessionToken));
}

/**
 * Rate limiter
 */
export class RateLimiter {
  private attempts: Map<string, { count: number; resetTime: number }> = new Map();
  private readonly windowMs: number;
  private readonly maxAttempts: number;
  private readonly lockoutMs: number;

  constructor(
    windowMs: number = 15 * 60 * 1000, // 15 minutes
    maxAttempts: number = 5,
    lockoutMs: number = 30 * 60 * 1000 // 30 minutes
  ) {
    this.windowMs = windowMs;
    this.maxAttempts = maxAttempts;
    this.lockoutMs = lockoutMs;
  }

  /**
   * Record attempt
   */
  recordAttempt(key: string): { allowed: boolean; remaining: number; resetTime: number } {
    const now = Date.now();
    const entry = this.attempts.get(key);

    if (!entry || now > entry.resetTime) {
      // New window
      this.attempts.set(key, { count: 1, resetTime: now + this.windowMs });
      return { allowed: true, remaining: this.maxAttempts - 1, resetTime: now + this.windowMs };
    }

    // Existing window
    if (entry.count >= this.maxAttempts) {
      // Locked out
      return { allowed: false, remaining: 0, resetTime: entry.resetTime + this.lockoutMs };
    }

    entry.count++;
    return { allowed: true, remaining: this.maxAttempts - entry.count, resetTime: entry.resetTime };
  }

  /**
   * Check if key is rate limited
   */
  isLimited(key: string): boolean {
    const entry = this.attempts.get(key);
    if (!entry) return false;

    const now = Date.now();
    if (now > entry.resetTime) {
      this.attempts.delete(key);
      return false;
    }

    return entry.count >= this.maxAttempts;
  }

  /**
   * Clear entry
   */
  clear(key: string): void {
    this.attempts.delete(key);
  }

  /**
   * Clear all
   */
  clearAll(): void {
    this.attempts.clear();
  }
}

/**
 * Middleware: Rate limiting
 */
export function createRateLimitMiddleware(rateLimiter: RateLimiter) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const { allowed, remaining, resetTime } = rateLimiter.recordAttempt(key);

    if (!allowed) {
      auditor.logEvent({
        type: SecurityEventType.RATE_LIMIT_EXCEEDED,
        ipAddress: key,
        userAgent: req.get('user-agent'),
        endpoint: req.path,
        method: req.method,
        details: { resetTime },
        severity: 'HIGH',
      });

      res.status(429).json({
        error: 'Too many requests',
        code: 'RATE_LIMIT_EXCEEDED',
        statusCode: 429,
        retryAfter: Math.ceil((resetTime - Date.now()) / 1000),
      });
      return;
    }

    // Set rate limit headers
    res.set('X-RateLimit-Limit', this.maxAttempts.toString());
    res.set('X-RateLimit-Remaining', remaining.toString());
    res.set('X-RateLimit-Reset', new Date(resetTime).toISOString());

    next();
  };
}

/**
 * Security headers middleware
 */
export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction): void {
  // Prevent MIME type sniffing
  res.set('X-Content-Type-Options', 'nosniff');

  // Prevent clickjacking
  res.set('X-Frame-Options', 'DENY');

  // Enable XSS protection
  res.set('X-XSS-Protection', '1; mode=block');

  // Content Security Policy
  res.set(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:"
  );

  // Strict Transport Security
  res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');

  // Referrer Policy
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');

  // Permissions Policy
  res.set(
    'Permissions-Policy',
    'geolocation=(), microphone=(), camera=(), payment=(), usb=(), magnetometer=()'
  );

  next();
}

/**
 * Input validation middleware
 */
export function inputValidationMiddleware(req: Request, res: Response, next: NextFunction): void {
  // Check all string inputs for injection attempts
  const checkInputs = (obj: any, path: string = ''): boolean => {
    if (typeof obj === 'string') {
      if (detectSQLInjection(obj)) {
        auditor.logEvent({
          type: SecurityEventType.SQL_INJECTION_ATTEMPT,
          ipAddress: req.ip,
          userAgent: req.get('user-agent'),
          endpoint: req.path,
          method: req.method,
          details: { input: obj.substring(0, 100), path },
          severity: 'HIGH',
        });
        return true;
      }

      if (detectXSS(obj)) {
        auditor.logEvent({
          type: SecurityEventType.XSS_ATTEMPT,
          ipAddress: req.ip,
          userAgent: req.get('user-agent'),
          endpoint: req.path,
          method: req.method,
          details: { input: obj.substring(0, 100), path },
          severity: 'HIGH',
        });
        return true;
      }
    } else if (typeof obj === 'object' && obj !== null) {
      for (const key in obj) {
        if (checkInputs(obj[key], `${path}.${key}`)) {
          return true;
        }
      }
    }

    return false;
  };

  if (checkInputs(req.body) || checkInputs(req.query) || checkInputs(req.params)) {
    res.status(400).json({
      error: 'Invalid input detected',
      code: 'INVALID_INPUT',
      statusCode: 400,
    });
    return;
  }

  next();
}

/**
 * Session tracker for suspicious activity detection
 */
export class SessionTracker {
  private sessions: Map<string, { userId?: string; loginTime: number; lastActivityTime: number }> = new Map();

  /**
   * Register session
   */
  registerSession(sessionId: string, userId?: string): void {
    const now = Date.now();
    this.sessions.set(sessionId, {
      userId,
      loginTime: now,
      lastActivityTime: now,
    });
  }

  /**
   * Update activity
   */
  updateActivity(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.lastActivityTime = Date.now();
    }
  }

  /**
   * Check for session timeout (24 hours)
   */
  isSessionTimedOut(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) return true;

    const sessionAge = Date.now() - session.loginTime;
    const maxSessionDuration = 24 * 60 * 60 * 1000; // 24 hours

    return sessionAge > maxSessionDuration;
  }

  /**
   * Remove session
   */
  removeSession(sessionId: string): void {
    this.sessions.delete(sessionId);
  }

  /**
   * Get user sessions count
   */
  getUserSessionCount(userId: string): number {
    let count = 0;
    this.sessions.forEach((session) => {
      if (session.userId === userId && !this.isSessionTimedOut(session.userId!)) {
        count++;
      }
    });
    return count;
  }
}

export const sessionTracker = new SessionTracker();
