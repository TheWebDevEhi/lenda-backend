/**
 * Input validation middleware
 * Uses simple schema validation
 */

import { Request, Response, NextFunction } from 'express';
import { Logger } from '../utils/logger';

const logger = new Logger('ValidationMiddleware');

export interface ValidationRule {
  [key: string]: {
    type: 'string' | 'number' | 'boolean' | 'object';
    required?: boolean;
    minLength?: number;
    maxLength?: number;
    min?: number;
    max?: number;
    pattern?: RegExp;
    enum?: any[];
  };
}

/**
 * Validates request body against a schema
 */
export function validateBody(schema: ValidationRule) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const errors: Record<string, string> = {};

    for (const [field, rule] of Object.entries(schema)) {
      const value = (req.body as any)[field];

      // Check required
      if (rule.required && (value === undefined || value === null || value === '')) {
        errors[field] = `${field} is required`;
        continue;
      }

      // Skip validation if not provided and not required
      if (value === undefined || value === null) {
        continue;
      }

      // Check type
      if (rule.type === 'string') {
        if (typeof value !== 'string') {
          errors[field] = `${field} must be a string`;
          continue;
        }
        if (rule.minLength && value.length < rule.minLength) {
          errors[field] = `${field} must be at least ${rule.minLength} characters`;
        }
        if (rule.maxLength && value.length > rule.maxLength) {
          errors[field] = `${field} must be at most ${rule.maxLength} characters`;
        }
        if (rule.pattern && !rule.pattern.test(value)) {
          errors[field] = `${field} has invalid format`;
        }
        if (rule.enum && !rule.enum.includes(value)) {
          errors[field] = `${field} must be one of: ${rule.enum.join(', ')}`;
        }
      } else if (rule.type === 'number') {
        if (typeof value !== 'number') {
          errors[field] = `${field} must be a number`;
          continue;
        }
        if (rule.min !== undefined && value < rule.min) {
          errors[field] = `${field} must be at least ${rule.min}`;
        }
        if (rule.max !== undefined && value > rule.max) {
          errors[field] = `${field} must be at most ${rule.max}`;
        }
      } else if (rule.type === 'boolean') {
        if (typeof value !== 'boolean') {
          errors[field] = `${field} must be a boolean`;
        }
      } else if (rule.type === 'object') {
        if (typeof value !== 'object' || value === null) {
          errors[field] = `${field} must be an object`;
        }
      }
    }

    if (Object.keys(errors).length > 0) {
      logger.warn('Validation failed', { errors, body: req.body });
      res.status(400).json({
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        statusCode: 400,
        details: errors,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    next();
  };
}

/**
 * Validates request query parameters
 */
export function validateQuery(schema: ValidationRule) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const errors: Record<string, string> = {};

    for (const [field, rule] of Object.entries(schema)) {
      const value = (req.query as any)[field];

      // Check required
      if (rule.required && (value === undefined || value === null || value === '')) {
        errors[field] = `${field} is required`;
        continue;
      }

      // Skip validation if not provided and not required
      if (value === undefined || value === null) {
        continue;
      }

      // Query params are always strings, so convert if needed
      let typedValue: any = value;
      if (rule.type === 'number') {
        typedValue = Number(value);
        if (isNaN(typedValue)) {
          errors[field] = `${field} must be a number`;
          continue;
        }
        if (rule.min !== undefined && typedValue < rule.min) {
          errors[field] = `${field} must be at least ${rule.min}`;
        }
        if (rule.max !== undefined && typedValue > rule.max) {
          errors[field] = `${field} must be at most ${rule.max}`;
        }
      } else if (rule.type === 'string') {
        if (rule.minLength && value.length < rule.minLength) {
          errors[field] = `${field} must be at least ${rule.minLength} characters`;
        }
        if (rule.maxLength && value.length > rule.maxLength) {
          errors[field] = `${field} must be at most ${rule.maxLength} characters`;
        }
        if (rule.pattern && !rule.pattern.test(value)) {
          errors[field] = `${field} has invalid format`;
        }
      }
    }

    if (Object.keys(errors).length > 0) {
      res.status(400).json({
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        statusCode: 400,
        details: errors,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    next();
  };
}

/**
 * Common validation patterns
 */
export const ValidationPatterns = {
  UUID: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  BITCOIN_ADDRESS: /^(bc1|[13])[a-zA-HJ-NP-Z0-9]{25,62}$/,
  ETHEREUM_ADDRESS: /^0x[a-fA-F0-9]{40}$/,
  TXID: /^[0-9a-fA-F]{64}$/,
  PUBLIC_KEY: /^[0-9a-fA-F]{66}$/, // 33 bytes compressed
  HEX_STRING: /^[0-9a-fA-F]*$/,
  NUMERIC_STRING: /^[0-9]+$/,
};
