/**
 * Configuration Management
 * Loads and validates environment variables and runtime config
 */

import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

// Load environment variables
dotenv.config();

export interface Config {
  // Bitcoin/Midl
  midl: {
    rpcUrl: string;
    apiKey: string;
  };

  // Arbitrum
  arbitrum: {
    rpcUrl: string;
    privateKey: string;
    usdc: {
      address: string;
    };
    repaymentWallet: string;
  };

  // Database
  database: {
    url: string;
    pgbouncer?: string;
  };

  // Pyth Network
  pyth: {
    serviceUrl: string;
  };

  // Auditor
  auditor: {
    apiUrl: string;
    jwtSecret: string;
  };

  // Platform
  platform: {
    maxLtvPercent: number;
    liquidationCheckIntervalMinutes: number;
  };

  // Server
  server: {
    port: number;
    nodeEnv: 'development' | 'staging' | 'production';
  };

  // Logging
  logging: {
    level: 'debug' | 'info' | 'warn' | 'error';
  };
}

function validateConfig(config: Config): void {
  const requiredBitcoin = [config.midl.rpcUrl];
  const requiredArbitrum = [
    config.arbitrum.rpcUrl,
    config.arbitrum.privateKey,
    config.arbitrum.usdc.address,
    config.arbitrum.repaymentWallet,
  ];
  const requiredDatabase = [config.database.url];
  const requiredPyth = [config.pyth.serviceUrl];
  const requiredAuditor = [config.auditor.apiUrl, config.auditor.jwtSecret];

  const allRequired = [
    ...requiredBitcoin,
    ...requiredArbitrum,
    ...requiredDatabase,
    ...requiredPyth,
    ...requiredAuditor,
  ];

  const missing = allRequired.filter((v) => !v);
  if (missing.length > 0) {
    throw new Error(`Missing required configuration: ${missing.join(', ')}`);
  }

  // Validate Arbitrum private key format
  if (!/^(0x)?[0-9a-fA-F]{64}$/.test(config.arbitrum.privateKey)) {
    throw new Error('Invalid ARBITRUM_PRIVATE_KEY format (must be 64 hex characters)');
  }

  // Validate USDC address format
  if (!/^0x[0-9a-fA-F]{40}$/.test(config.arbitrum.usdc.address)) {
    throw new Error('Invalid USDC token address format');
  }

  // Validate MAX_LTV_PERCENT
  if (config.platform.maxLtvPercent <= 0 || config.platform.maxLtvPercent > 100) {
    throw new Error('MAX_LTV_PERCENT must be between 0 and 100');
  }
}

export function loadConfig(): Config {
  const config: Config = {
    midl: {
      rpcUrl: process.env.MIDL_RPC_URL || 'https://testnet-rpc.midl.xyz',
      apiKey: process.env.MIDL_API_KEY || '',
    },
    arbitrum: {
      rpcUrl: process.env.ARBITRUM_RPC_URL || 'https://sepolia-rollup.arbitrum.io/rpc',
      privateKey: process.env.ARBITRUM_PRIVATE_KEY || '',
      usdc: {
        address: process.env.USDC_TOKEN_ADDRESS || '0xaf88d065e77c8cC2239327C5EDb3A432268e5831',
      },
      repaymentWallet: process.env.REPAYMENT_WALLET_ADDRESS || '',
    },
    database: {
      url:
        process.env.DATABASE_URL ||
        'postgresql://localhost:5432/lenda',
      pgbouncer: process.env.PGBOUNCER_URL,
    },
    pyth: {
      serviceUrl:
        process.env.PYTH_PRICE_SERVICE_URL || 'https://hermes.pyth.network',
    },
    auditor: {
      apiUrl: process.env.AUDITOR_API_URL || 'http://localhost:3001',
      jwtSecret: process.env.AUDITOR_JWT_SECRET || '',
    },
    platform: {
      maxLtvPercent: parseInt(process.env.MAX_LTV_PERCENT || '70', 10),
      liquidationCheckIntervalMinutes: parseInt(
        process.env.LIQUIDATION_CHECK_INTERVAL_MINUTES || '5',
        10
      ),
    },
    server: {
      port: parseInt(process.env.PORT || '3000', 10),
      nodeEnv: (process.env.NODE_ENV as any) || 'development',
    },
    logging: {
      level: (process.env.LOG_LEVEL as any) || 'info',
    },
  };

  validateConfig(config);
  return config;
}

// Singleton config instance
let configInstance: Config | null = null;

export function getConfig(): Config {
  if (!configInstance) {
    configInstance = loadConfig();
  }
  return configInstance;
}
