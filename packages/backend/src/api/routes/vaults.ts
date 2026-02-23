/**
 * Vault API Routes
 * Handles vault creation, retrieval, and UTXO management
 */

import { Router, Request, Response } from 'express';
import { verifyToken } from './auth';
import { validateBody, validateQuery, ValidationPatterns } from './validation';
import { asyncHandler, Errors } from './errors';
import { VaultService } from '../core/vault';
import { CollateralService } from '../services/collateral';
import { LoanService } from '../services/loan';
import { getTxConfirmations, getUtxosForAddress } from '../services/depositWatcher';
import {
  CreateVaultRequest,
  VaultResponse,
  VaultDetailResponse,
  VaultUtxosResponse,
  UtxoResponse,
} from './types';

const router = Router();
const vaultService = new VaultService();
const collateralService = new CollateralService();
const loanService = new LoanService();

/**
 * POST /api/vaults
 * Create a new 2-of-3 multisig vault
 */
router.post(
  '/',
  verifyToken,
  validateBody({
    publicKeyA: {
      type: 'string',
      required: true,
      pattern: ValidationPatterns.PUBLIC_KEY,
    },
    publicKeyB: {
      type: 'string',
      required: true,
      pattern: ValidationPatterns.PUBLIC_KEY,
    },
    publicKeyC: {
      type: 'string',
      required: true,
      pattern: ValidationPatterns.PUBLIC_KEY,
    },
  }),
  asyncHandler(async (req: Request, res: Response) => {
    const { publicKeyA, publicKeyB, publicKeyC } = req.body as CreateVaultRequest;
    const userId = req.user!.userId;

    const vault = await vaultService.createVault(userId, publicKeyA, publicKeyB, publicKeyC);

    const response: VaultResponse = {
      vaultId: vault.id,
      vaultAddress: vault.vaultAddress,
      publicKeyA: vault.publicKeyA,
      publicKeyB: vault.publicKeyB,
      publicKeyC: vault.publicKeyC,
      createdAt: vault.createdAt.toISOString(),
    };

    res.status(201).json(response);
  })
);

/**
 * GET /api/vaults/:vaultId/deposit-status
 * Check deposit confirmation status for a vault
 */
router.get(
  '/:vaultId/deposit-status',
  verifyToken,
  asyncHandler(async (req: Request, res: Response) => {
    const { vaultId } = req.params;
    const userId = req.user!.userId;

    // Verify user owns this vault
    const vault = await vaultService.getVault(vaultId);
    if (!vault || vault.userId !== userId) {
      throw Errors.FORBIDDEN('You do not own this vault');
    }

    // Get UTXOs and their confirmation counts
    const utxos = await collateralService.getVaultUtxos(vaultId, true);
    const confirmations: any[] = [];

    for (const utxo of utxos) {
      const confs = await getTxConfirmations(utxo.txid);
      confirmations.push({
        txid: utxo.txid,
        vout: utxo.vout,
        amount: utxo.amount,
        confirmations: confs ?? 0,
        confirmed: (confs ?? 0) >= 1,
      });
    }

    res.json({
      vaultId,
      vaultAddress: vault.vaultAddress,
      totalUtxos: utxos.length,
      deposits: confirmations,
    });
  })
);

/**
 * GET /api/vaults/:vaultId/scan-deposits
 * Scan the vault address for new deposits on-chain
 */
router.get(
  '/:vaultId/scan-deposits',
  verifyToken,
  asyncHandler(async (req: Request, res: Response) => {
    const { vaultId } = req.params;
    const userId = req.user!.userId;

    // Verify user owns this vault
    const vault = await vaultService.getVault(vaultId);
    if (!vault || vault.userId !== userId) {
      throw Errors.FORBIDDEN('You do not own this vault');
    }

    // Fetch UTXOs from blockchain
    const onChainUtxos = await getUtxosForAddress(vault.vaultAddress);

    if (!onChainUtxos) {
      return res.json({
        vaultId,
        vaultAddress: vault.vaultAddress,
        newDeposits: 0,
        deposits: [],
        error: 'Unable to scan deposits at this time',
      });
    }

    // Record any new UTXOs
    const deposits = [];
    for (const utxo of onChainUtxos) {
      try {
        // Check if UTXO already recorded
        const existing = await collateralService.getVaultUtxos(vaultId, false);
        const isNew = !existing.some((u) => u.txid === utxo.txid && u.vout === utxo.vout);

        if (isNew) {
          await collateralService.recordUtxo(
            vaultId,
            utxo.txid,
            utxo.vout,
            utxo.value.toString(),
            '' // scriptPubKey not needed for tracking
          );
        }

        const confs = await getTxConfirmations(utxo.txid);
        deposits.push({
          txid: utxo.txid,
          vout: utxo.vout,
          amount: utxo.value.toString(),
          confirmations: confs ?? 0,
          confirmed: (confs ?? 0) >= 1,
          isNew,
        });
      } catch (error) {
        // Log but continue
        console.error('Error recording UTXO', error);
      }
    }

    res.json({
      vaultId,
      vaultAddress: vault.vaultAddress,
      newDeposits: deposits.filter((d) => d.isNew).length,
      deposits,
    });
  })
);

export default router;

/**
 * GET /api/vaults/:vaultId
 * Get vault details including balance
 */
router.get(
  '/:vaultId',
  verifyToken,
  asyncHandler(async (req: Request, res: Response) => {
    const { vaultId } = req.params;
    const userId = req.user!.userId;

    const vault = await vaultService.getVault(vaultId);
    if (!vault) {
      throw Errors.VAULT_NOT_FOUND();
    }

    // Verify user owns this vault
    if (vault.userId !== userId) {
      throw Errors.FORBIDDEN('You do not own this vault');
    }

    const balance = await collateralService.getVaultBalance(vaultId);

    const response: VaultDetailResponse = {
      vaultId: vault.id,
      vaultAddress: vault.vaultAddress,
      publicKeyA: vault.publicKeyA,
      publicKeyB: vault.publicKeyB,
      publicKeyC: vault.publicKeyC,
      balance: balance.toString(),
      createdAt: vault.createdAt.toISOString(),
    };

    res.json(response);
  })
);

/**
 * GET /api/vaults/:vaultId/utxos
 * List all UTXOs for a vault (optionally filter by spent status)
 */
router.get(
  '/:vaultId/utxos',
  verifyToken,
  validateQuery({
    spent: {
      type: 'string',
      required: false,
      enum: ['true', 'false'],
    },
  }),
  asyncHandler(async (req: Request, res: Response) => {
    const { vaultId } = req.params;
    const { spent } = req.query;
    const userId = req.user!.userId;

    // Verify user owns this vault
    const vault = await vaultService.getVault(vaultId);
    if (!vault || vault.userId !== userId) {
      throw Errors.FORBIDDEN('You do not own this vault');
    }

    // Determine which UTXOs to fetch
    const onlyUnspent = spent === 'false' ? true : spent === 'true' ? false : true;
    const utxos = await collateralService.getVaultUtxos(vaultId, onlyUnspent);

    // Fetch BRC-20 data for each UTXO
    const utxoResponses: UtxoResponse[] = [];
    for (const utxo of utxos) {
      const brc20List = await collateralService.getUtxoBrc20(utxo.id);
      const response: UtxoResponse = {
        utxoId: utxo.id,
        txid: utxo.txid,
        vout: utxo.vout,
        amount: utxo.amount,
        isSpent: utxo.isSpent,
        brc20: brc20List[0]
          ? {
              inscriptionId: brc20List[0].inscriptionId,
              tokenTicker: brc20List[0].tokenTicker,
              tokenAmount: brc20List[0].tokenAmount,
              tokenDecimals: brc20List[0].tokenDecimals,
            }
          : undefined,
      };
      utxoResponses.push(response);
    }

    const vaultUtxosResponse: VaultUtxosResponse = {
      utxos: utxoResponses,
      total: utxoResponses.length,
      vaultAddress: vault.vaultAddress,
    };

    res.json(vaultUtxosResponse);
  })
);

/**
 * GET /api/users/:userId/vaults
 * List all vaults for a user
 */
router.get(
  '/user/:userId',
  verifyToken,
  asyncHandler(async (req: Request, res: Response) => {
    const { userId } = req.params;
    const currentUserId = req.user!.userId;

    // Users can only view their own vaults
    if (userId !== currentUserId) {
      throw Errors.FORBIDDEN('You can only view your own vaults');
    }

    const vaults = await vaultService.getUserVaults(userId);

    const responses: VaultResponse[] = vaults.map((vault) => ({
      vaultId: vault.id,
      vaultAddress: vault.vaultAddress,
      publicKeyA: vault.publicKeyA,
      publicKeyB: vault.publicKeyB,
      publicKeyC: vault.publicKeyC,
      createdAt: vault.createdAt.toISOString(),
    }));

    res.json({
      vaults: responses,
      total: responses.length,
    });
  })
);

export default router;
