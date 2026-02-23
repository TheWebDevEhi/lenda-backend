/**
 * Error handling middleware and utilities
 */

import { Request, Response, NextFunction } from 'express';
import { Logger } from '../utils/logger';
import { ErrorResponse } from './types';

const logger = new Logger('ErrorHandler');

/**
 * Custom application error
 */
export class AppError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
    public details?: Record<string, any>
  ) {
    super(message);
    this.name = 'AppError';
  }
}

/**
 * Common HTTP errors
 */
export const Errors = {
  // 400 Bad Request
  INVALID_REQUEST: (message: string = 'Invalid request') =>
    new AppError(400, 'INVALID_REQUEST', message),
  INVALID_INPUT: (field: string) =>
    new AppError(400, 'INVALID_INPUT', `Invalid ${field}`),
  VALIDATION_ERROR: (details: Record<string, string>) =>
    new AppError(400, 'VALIDATION_ERROR', 'Validation failed', details),
  
  // 401 Unauthorized
  UNAUTHORIZED: (message: string = 'Unauthorized') =>
    new AppError(401, 'UNAUTHORIZED', message),
  INVALID_CREDENTIALS: () =>
    new AppError(401, 'INVALID_CREDENTIALS', 'Invalid credentials'),
  
  // 403 Forbidden
  FORBIDDEN: (message: string = 'Forbidden') =>
    new AppError(403, 'FORBIDDEN', message),
  ADMIN_REQUIRED: () =>
    new AppError(403, 'ADMIN_REQUIRED', 'Admin access required'),
  
  // 404 Not Found
  NOT_FOUND: (resource: string) =>
    new AppError(404, `${resource.toUpperCase()}_NOT_FOUND`, `${resource} not found`),
  VAULT_NOT_FOUND: () =>
    new AppError(404, 'VAULT_NOT_FOUND', 'Vault not found'),
  LOAN_NOT_FOUND: () =>
    new AppError(404, 'LOAN_NOT_FOUND', 'Loan not found'),
  USER_NOT_FOUND: () =>
    new AppError(404, 'USER_NOT_FOUND', 'User not found'),
  
  // 409 Conflict
  VAULT_EXISTS: () =>
    new AppError(409, 'VAULT_EXISTS', 'Vault already exists'),
  INSUFFICIENT_COLLATERAL: () =>
    new AppError(409, 'INSUFFICIENT_COLLATERAL', 'Insufficient collateral value'),
  LTV_EXCEEDED: () =>
    new AppError(409, 'LTV_EXCEEDED', 'Loan would exceed maximum LTV'),
  INSUFFICIENT_BALANCE: () =>
    new AppError(409, 'INSUFFICIENT_BALANCE', 'Insufficient balance'),
  
  // 500 Internal Server Error
  INTERNAL_ERROR: (message: string = 'Internal server error') =>
    new AppError(500, 'INTERNAL_ERROR', message),
  DATABASE_ERROR: () =>
    new AppError(500, 'DATABASE_ERROR', 'Database operation failed'),
  RPC_ERROR: () =>
    new AppError(500, 'RPC_ERROR', 'Bitcoin RPC call failed'),
};

/**
 * Error handling middleware
 */
export function errorHandler(
  err: Error | AppError,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const timestamp = new Date().toISOString();

  if (err instanceof AppError) {
    logger.warn(`API Error: ${err.code}`, {
      statusCode: err.statusCode,
      message: err.message,
      details: err.details,
    });

    const response: ErrorResponse = {
      error: err.message,
      code: err.code,
      statusCode: err.statusCode,
      details: err.details,
      timestamp,
    };

    res.status(err.statusCode).json(response);
  } else {
    logger.error('Unhandled error', err);

    const response: ErrorResponse = {
      error: 'Internal server error',
      code: 'INTERNAL_ERROR',
      statusCode: 500,
      timestamp,
    };

    res.status(500).json(response);
  }
}

/**
 * Async route wrapper to catch errors
 */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
