/**
 * Arbitrum USDC Service
 * Handles USDC transfers on Arbitrum network (loan issuance and repayment detection)
 */

import { ethers } from 'ethers';
import { Logger } from '../utils/logger';
import { getConfig } from '../utils/config';

// USDC ABI (standard ERC20 + Transfer events)
const USDC_ABI = [
  'function balanceOf(address owner) public view returns (uint256)',
  'function transfer(address to, uint256 amount) public returns (bool)',
  'function approve(address spender, uint256 amount) public returns (bool)',
  'function allowance(address owner, address spender) public view returns (uint256)',
  'event Transfer(address indexed from, address indexed to, uint256 value)',
];

export interface TransferEvent {
  from: string;
  to: string;
  amount: bigint;
  txHash: string;
  blockNumber: number;
  timestamp?: number;
}

export class ArbitrumUsdcService {
  private logger: Logger;
  private provider: ethers.JsonRpcProvider;
  private wallet: ethers.Wallet;
  private usdcContract: ethers.Contract;
  private usdcAddress: string;

  constructor() {
    this.logger = new Logger('ArbitrumUsdcService');
    const config = getConfig();

    // Initialize provider and wallet
    this.provider = new ethers.JsonRpcProvider(config.arbitrum.rpcUrl);
    this.wallet = new ethers.Wallet(config.arbitrum.privateKey, this.provider);
    this.usdcAddress = config.arbitrum.usdc.address;

    // Initialize USDC contract
    this.usdcContract = new ethers.Contract(
      this.usdcAddress,
      USDC_ABI,
      this.wallet
    );
  }

  /**
   * Transfers USDC to a recipient (loan issuance)
   */
  public async transferUsdc(to: string, amount: bigint): Promise<string> {
    try {
      this.logger.info(`Transferring ${ethers.formatUnits(amount, 6)} USDC to ${to}`);

      // Check balance
      const balance = await this.getBalance(this.wallet.address);
      if (balance < amount) {
        throw new Error(
          `Insufficient USDC balance: ${ethers.formatUnits(balance, 6)} < ${ethers.formatUnits(amount, 6)}`
        );
      }

      // Execute transfer
      const tx = await this.usdcContract.transfer(to, amount);
      const receipt = await tx.wait();

      if (!receipt?.hash) {
        throw new Error('Transfer failed: no transaction hash');
      }

      this.logger.info(`USDC transfer successful: ${receipt.hash}`);
      return receipt.hash;
    } catch (error) {
      this.logger.error('Failed to transfer USDC', error);
      throw error;
    }
  }

  /**
   * Gets the USDC balance for an address
   */
  public async getBalance(address: string): Promise<bigint> {
    try {
      const balance = await this.usdcContract.balanceOf(address);
      return balance as bigint;
    } catch (error) {
      this.logger.error(`Failed to get balance for ${address}`, error);
      throw error;
    }
  }

  /**
   * Listens for USDC transfers to the repayment address
   */
  public async listenForRepayments(
    repaymentAddress: string,
    callback: (event: TransferEvent) => Promise<void>,
    fromBlock: number = 'latest' as any
  ): Promise<void> {
    try {
      this.logger.info(`Setting up listener for repayments to ${repaymentAddress}`);

      const filter = this.usdcContract.filters.Transfer(null, repaymentAddress);

      // Listen for new events
      this.usdcContract.on(filter, async (from, to, amount, event) => {
        try {
          const tx = await this.provider.getTransaction(event.transactionHash);
          const block = await this.provider.getBlock(event.blockNumber);

          const transferEvent: TransferEvent = {
            from,
            to,
            amount,
            txHash: event.transactionHash,
            blockNumber: event.blockNumber,
            timestamp: block?.timestamp,
          };

          this.logger.info(`Repayment detected: ${amount} USDC from ${from}`, {
            txHash: event.transactionHash,
          });

          await callback(transferEvent);
        } catch (error) {
          this.logger.error('Error processing repayment event', error);
        }
      });
    } catch (error) {
      this.logger.error('Failed to set up repayment listener', error);
      throw error;
    }
  }

  /**
   * Queries past transfer events to a specific address
   */
  public async getPastTransfers(
    repaymentAddress: string,
    fromBlock: number,
    toBlock: number | 'latest' = 'latest'
  ): Promise<TransferEvent[]> {
    try {
      const filter = this.usdcContract.filters.Transfer(null, repaymentAddress);
      const events = await this.usdcContract.queryFilter(filter, fromBlock, toBlock);

      const transfers: TransferEvent[] = [];

      for (const event of events) {
        const tx = await this.provider.getTransaction(event.transactionHash);
        const block = await this.provider.getBlock(event.blockNumber);

        transfers.push({
          from: event.args?.from || '',
          to: event.args?.to || '',
          amount: event.args?.value || BigInt(0),
          txHash: event.transactionHash,
          blockNumber: event.blockNumber,
          timestamp: block?.timestamp,
        });
      }

      return transfers;
    } catch (error) {
      this.logger.error('Failed to query past transfers', error);
      throw error;
    }
  }

  /**
   * Verifies if a transaction is confirmed
   */
  public async isTransactionConfirmed(txHash: string, confirmations: number = 12): Promise<boolean> {
    try {
      const tx = await this.provider.getTransaction(txHash);
      if (!tx) return false;

      const receipt = await this.provider.getTransactionReceipt(txHash);
      if (!receipt) return false;

      const blockNumber = await this.provider.getBlockNumber();
      const txConfirmations = blockNumber - receipt.blockNumber;

      return txConfirmations >= confirmations;
    } catch (error) {
      this.logger.error(`Failed to check confirmations for ${txHash}`, error);
      return false;
    }
  }

  /**
   * Gets the current gas price
   */
  public async getGasPrice(): Promise<bigint> {
    try {
      const feeData = await this.provider.getFeeData();
      return feeData.gasPrice || BigInt(0);
    } catch (error) {
      this.logger.error('Failed to get gas price', error);
      throw error;
    }
  }
}
