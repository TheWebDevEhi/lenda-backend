/**
 * Loan API Routes
 * Handles loan issuance, retrieval, and liquidation status
 */

import { Router, Request, Response } from 'express';
import { verifyToken } from '../auth';
import { validateBody, validateQuery, ValidationPatterns } from '../validation';
import { asyncHandler, Errors } from '../errors';
import { PriceService } from '../../services/price';
import { LoanService } from '../../services/loan';
import { VaultService } from '../../core/vault';
import { ArbitrumUsdcService } from '../../services/arbitrum-usdc';
import { getConfig } from '../../utils/config';
import {
  IssueLoanRequest,
  LoanResponse,
  LoanDetailResponse,
  UserLoansResponse,
  ReleaseLoanResponse,
  LoanLiquidationsResponse,
  LiquidationEventResponse,
} from '../types';

const router = Router();
const priceService = new PriceService();
const loanService = new LoanService();
const vaultService = new VaultService();
const arbitrumUsdc = new ArbitrumUsdcService();

/**
 * POST /api/loans
 * Request a loan against collateral
 */
router.post(
  '/',
  verifyToken,
  validateBody({
    vaultId: {
      type: 'string',
      required: true,
      pattern: ValidationPatterns.UUID,
    },
    loanAmount: {
      type: 'string',
      required: true,
      pattern: ValidationPatterns.NUMERIC_STRING,
    },
    arbitrumWallet: {
      type: 'string',
      required: true,
      pattern: ValidationPatterns.ETHEREUM_ADDRESS,
    },
  }),
  asyncHandler(async (req: Request, res: Response) => {
    const { vaultId, loanAmount, arbitrumWallet } = req.body as IssueLoanRequest;
    const userId = req.user!.userId;

    // Verify user owns the vault
    const vault = await vaultService.getVault(vaultId);
    if (!vault || vault.userId !== userId) {
      throw Errors.FORBIDDEN('You do not own this vault');
    }

    // TODO: Check if vault has sufficient collateral
    // For now, this is a placeholder
    const maxLoanAmount = BigInt('10000000000'); // 10 USDC * 10^6 (placeholder)
    const requestedAmount = BigInt(loanAmount);

    if (requestedAmount > maxLoanAmount) {
      throw Errors.LTV_EXCEEDED();
    }

    // TODO: Create loan record and issue USDC
    // For now, return success placeholder
    const config = getConfig();

    const response: LoanResponse = {
      loanId: 'loan-placeholder',
      vaultId,
      status: 'active',
      loanAmount,
      collateralValueUsd: 10000,
      collateralAsset: 'BTC',
      ltvPercentAtIssuance: config.platform.maxLtvPercent,
      currentLtvPercent: config.platform.maxLtvPercent,
      confirmations: 0,
      isConfirmed: false,
      issuanceTxHash: '0xplaceholder',
      createdAt: new Date().toISOString(),
    };

    res.status(201).json(response);
  })
);

/**
 * GET /api/loans/:loanId
 * Get loan details
 */
router.get(
  '/:loanId',
  verifyToken,
  asyncHandler(async (req: Request, res: Response) => {
    const { loanId } = req.params;
    const userId = req.user!.userId;

    const loan = await loanService.getLoan(loanId);
    if (!loan) {
      throw Errors.LOAN_NOT_FOUND();
    }

    // Verify user owns this loan
    if (loan.userId !== userId) {
      throw Errors.FORBIDDEN('You do not own this loan');
    }

    const response: LoanDetailResponse = {
      loanId: loan.id,
      vaultId: loan.vaultId,
      status: loan.status,
      loanAmount: loan.loanAmount,
      collateralValueUsd: loan.collateralValueUsd,
      collateralAsset: loan.collateralAsset,
      collateralUtxo: loan.collateralUtxo,
      collateralAmount: loan.collateralAmount,
      arbitrumWallet: loan.arbitrumWallet,
      ltvPercentAtIssuance: loan.ltvPercentAtIssuance,
      currentLtvPercent: loan.currentLtvPercent,
      confirmations: loan.confirmations,
      isConfirmed: loan.isConfirmed,
      issuanceTxHash: loan.issuanceTxHash,
      createdAt: loan.createdAt.toISOString(),
      confirmedAt: loan.confirmedAt?.toISOString(),
      repaidAt: loan.repaidAt?.toISOString(),
      liquidatedAt: loan.liquidatedAt?.toISOString(),
    };

    res.json(response);
  })
);

/**
 * GET /api/users/:userId/loans
 * List all loans for a user
 */
router.get(
  '/user/:userId',
  verifyToken,
  validateQuery({
    status: {
      type: 'string',
      required: false,
      enum: ['active', 'repaid', 'liquidated', 'defaulted'],
    },
  }),
  asyncHandler(async (req: Request, res: Response) => {
    const { userId } = req.params;
    const { status } = req.query;
    const currentUserId = req.user!.userId;

    // Users can only view their own loans
    if (userId !== currentUserId) {
      throw Errors.FORBIDDEN('You can only view your own loans');
    }

    let loans = await loanService.getUserLoans(userId);

    // Filter by status if provided
    if (status) {
      loans = loans.filter((loan) => loan.status === status);
    }

    const responses: LoanResponse[] = loans.map((loan) => ({
      loanId: loan.id,
      vaultId: loan.vaultId,
      status: loan.status,
      loanAmount: loan.loanAmount,
      collateralValueUsd: loan.collateralValueUsd,
      collateralAsset: loan.collateralAsset,
      ltvPercentAtIssuance: loan.ltvPercentAtIssuance,
      currentLtvPercent: loan.currentLtvPercent,
      confirmations: loan.confirmations,
      isConfirmed: loan.isConfirmed,
      issuanceTxHash: loan.issuanceTxHash,
      createdAt: loan.createdAt.toISOString(),
    }));

    const response: UserLoansResponse = {
      loans: responses,
      total: responses.length,
      userId,
    };

    res.json(response);
  })
);

/**
 * POST /api/loans/:loanId/release-collateral
 * Initiate collateral release (after repayment)
 */
router.post(
  '/:loanId/release-collateral',
  verifyToken,
  asyncHandler(async (req: Request, res: Response) => {
    const { loanId } = req.params;
    const userId = req.user!.userId;

    const loan = await loanService.getLoan(loanId);
    if (!loan) {
      throw Errors.LOAN_NOT_FOUND();
    }

    // Verify user owns this loan
    if (loan.userId !== userId) {
      throw Errors.FORBIDDEN('You do not own this loan');
    }

    // Verify loan is in appropriate status for release
    if (loan.status !== 'repaid') {
      throw Errors.INVALID_REQUEST('Loan must be in repaid status');
    }

    // TODO: Build PSBT and sign with Key B
    // Return PSBT for user to co-sign

    const response: ReleaseLoanResponse = {
      status: 'pending',
      message: 'PSBT created for collateral release',
      psbtForUserSigning: 'cHNidP8BAP...base64...', // Placeholder
    };

    res.json(response);
  })
);

/**
 * GET /api/loans/:loanId/liquidations
 * Get liquidation history for a loan
 */
router.get(
  '/:loanId/liquidations',
  verifyToken,
  asyncHandler(async (req: Request, res: Response) => {
    const { loanId } = req.params;
    const userId = req.user!.userId;

    const loan = await loanService.getLoan(loanId);
    if (!loan) {
      throw Errors.LOAN_NOT_FOUND();
    }

    // Verify user owns this loan
    if (loan.userId !== userId) {
      throw Errors.FORBIDDEN('You do not own this loan');
    }

    // TODO: Fetch liquidation events from database
    // For now, return empty array
    const liquidationEvents: LiquidationEventResponse[] = [];

    const response: LoanLiquidationsResponse = {
      events: liquidationEvents,
      total: liquidationEvents.length,
      loanId,
    };

    res.json(response);
  })
);

export default router;
