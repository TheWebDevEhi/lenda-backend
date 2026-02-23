/**
 * Test Utilities and Helpers
 * Provides common test setup, fixtures, and helper functions
 */

import { ResponseType } from '../src/api/types';
import { AppError } from '../src/api/errors';

/**
 * Test Constants
 */
export const TEST_CONSTANTS = {
  // User IDs (valid UUIDs)
  USER_ID_1: '550e8400-e29b-41d4-a716-446655440001',
  USER_ID_2: '550e8400-e29b-41d4-a716-446655440002',
  ADMIN_ID: '550e8400-e29b-41d4-a716-446655440099',

  // Wallet addresses
  WALLET_BTC_1: 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4',
  WALLET_BTC_2: 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq',
  WALLET_ETH_1: '0x1234567890123456789012345678901234567890',
  WALLET_ETH_2: '0xabcdefabcdefabcdefabcdefabcdefabcdefabcd',

  // Public Keys (compressed Bitcoin keys)
  PUBLIC_KEY_1: '0279BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798',
  PUBLIC_KEY_2: '02C6047F9441ED7D6D3045406E95C07CD85C778E4B8CEF3CA7D91D92E47816A7B8',
  PUBLIC_KEY_3: '02F9308A019258C31049344F85F89D5229B531C845836F99B08601F113BCE036F9',

  // Transaction IDs
  TXN_ID_1: 'a' + '0'.repeat(63), // 64 hex chars
  TXN_ID_2: 'b' + '0'.repeat(63),

  // Bitcoin addresses
  BITCOIN_ADDR_SEGWIT: 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4',
  BITCOIN_ADDR_LEGACY: '1A1z7agoat2YzNyWeCHqXvCq9vQb3PBbDb',
  BITCOIN_ADDR_MULTISIG: '3J98t1WpEZ73CNmYviecrnyiWrnqRhWNLy',

  // Ethereum addresses
  ETHEREUM_ADDR_1: '0x1234567890123456789012345678901234567890',
  ETHEREUM_ADDR_2: '0xabcdefabcdefabcdefabcdefabcdefabcdefabcd',

  // JWT secret (for testing)
  JWT_SECRET: 'test-secret-key-32-characters-long!',

  // Amounts
  AMOUNT_1_BTC: '1.00000000',
  AMOUNT_2_BTC: '2.50000000',
  AMOUNT_100_USDC: '100.00',
  AMOUNT_500_USDC: '500.00',

  // Time constants
  THIRTY_DAYS_MS: 30 * 24 * 60 * 60 * 1000,
  ONE_HOUR_MS: 60 * 60 * 1000,
  ONE_MINUTE_MS: 60 * 1000,
};

/**
 * Test Data Factories
 */
export const Factories = {
  /**
   * Create test JWT token
   */
  createToken: (
    userId: string = TEST_CONSTANTS.USER_ID_1,
    wallet: string = TEST_CONSTANTS.WALLET_BTC_1,
    isAdmin: boolean = false
  ): string => {
    // Mock JWT token creation
    // In real tests, use actual JWT generation
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString(
      'base64'
    );
    const payload = Buffer.from(
      JSON.stringify({
        userId,
        wallet,
        isAdmin,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60,
      })
    ).toString('base64');

    return `${header}.${payload}.test-signature`;
  },

  /**
   * Create test vault request
   */
  createVaultRequest: (publicKeys = [
    TEST_CONSTANTS.PUBLIC_KEY_1,
    TEST_CONSTANTS.PUBLIC_KEY_2,
    TEST_CONSTANTS.PUBLIC_KEY_3,
  ]) => ({
    publicKeys,
  }),

  /**
   * Create test loan request
   */
  createLoanRequest: (
    vaultId: string = '550e8400-e29b-41d4-a716-446655440001',
    amount: string = TEST_CONSTANTS.AMOUNT_100_USDC,
    duration: number = 30
  ) => ({
    vaultId,
    usdcAmount: amount,
    durationDays: duration,
  }),

  /**
   * Create test UTXO
   */
  createUTXO: (
    txid: string = TEST_CONSTANTS.TXN_ID_1,
    vout: number = 0,
    amount: string = TEST_CONSTANTS.AMOUNT_1_BTC,
    spent: boolean = false
  ) => ({
    txid,
    vout,
    amount,
    spent,
    address: TEST_CONSTANTS.BITCOIN_ADDR_SEGWIT,
    scriptPubKey: 'test-script',
    brc20Data: null,
    blockHeight: 100000,
    confirmations: 10,
  }),

  /**
   * Create test vault response
   */
  createVaultResponse: (
    id: string = '550e8400-e29b-41d4-a716-446655440001',
    owner: string = TEST_CONSTANTS.USER_ID_1,
    balance: string = TEST_CONSTANTS.AMOUNT_2_BTC
  ) => ({
    id,
    owner,
    address: TEST_CONSTANTS.BITCOIN_ADDR_SEGWIT,
    publicKeys: [
      TEST_CONSTANTS.PUBLIC_KEY_1,
      TEST_CONSTANTS.PUBLIC_KEY_2,
      TEST_CONSTANTS.PUBLIC_KEY_3,
    ],
    balance,
    utxoCount: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }),

  /**
   * Create test loan response
   */
  createLoanResponse: (
    id: string = '550e8400-e29b-41d4-a716-446655440002',
    vaultId: string = '550e8400-e29b-41d4-a716-446655440001',
    borrower: string = TEST_CONSTANTS.USER_ID_1,
    amount: string = TEST_CONSTANTS.AMOUNT_100_USDC,
    status: string = 'active'
  ) => ({
    id,
    vaultId,
    borrower,
    usdcAmount: amount,
    collateralAmount: TEST_CONSTANTS.AMOUNT_1_BTC,
    ltvRatio: 0.5,
    status,
    issuedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    repaidAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }),
};

/**
 * Test Assertions Helpers
 */
export const Assertions = {
  /**
   * Assert valid API response structure
   */
  assertValidResponse: (response: any, expectedType: string): void => {
    // Check response has required fields based on type
    switch (expectedType) {
      case 'vault':
        expect(response).toHaveProperty('id');
        expect(response).toHaveProperty('owner');
        expect(response).toHaveProperty('address');
        expect(response).toHaveProperty('publicKeys');
        expect(response).toHaveProperty('balance');
        break;
      case 'loan':
        expect(response).toHaveProperty('id');
        expect(response).toHaveProperty('vaultId');
        expect(response).toHaveProperty('borrower');
        expect(response).toHaveProperty('usdcAmount');
        expect(response).toHaveProperty('status');
        break;
      case 'list':
        expect(Array.isArray(response)).toBe(true);
        break;
    }
  },

  /**
   * Assert valid error response
   */
  assertValidErrorResponse: (response: any, expectedCode?: string, expectedStatus?: number): void => {
    expect(response).toHaveProperty('error');
    expect(response.error).toHaveProperty('code');
    expect(response.error).toHaveProperty('message');
    expect(response.error).toHaveProperty('details');

    if (expectedCode) {
      expect(response.error.code).toBe(expectedCode);
    }

    if (expectedStatus) {
      expect(response.statusCode).toBe(expectedStatus);
    }
  },

  /**
   * Assert JWT token structure
   */
  assertValidJWT: (token: string): void => {
    const parts = token.split('.');
    expect(parts).toHaveLength(3);

    try {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString());
      expect(payload).toHaveProperty('userId');
      expect(payload).toHaveProperty('wallet');
      expect(payload).toHaveProperty('isAdmin');
      expect(payload).toHaveProperty('iat');
      expect(payload).toHaveProperty('exp');
    } catch (error) {
      throw new Error('Invalid JWT payload');
    }
  },

  /**
   * Assert Bitcoin address format
   */
  assertValidBitcoinAddress: (address: string): void => {
    // Should be valid segwit, legacy, or multisig
    const isSegwit = /^bc1[a-z0-9]{39,59}$/.test(address);
    const isLegacy = /^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(address);
    const isMultisig = /^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(address);

    expect(isSegwit || isLegacy || isMultisig).toBe(true);
  },

  /**
   * Assert Ethereum address format
   */
  assertValidEthereumAddress: (address: string): void => {
    expect(/^0x[0-9a-fA-F]{40}$/.test(address)).toBe(true);
  },
};

/**
 * Test Setup Helpers
 */
export const TestSetup = {
  /**
   * Create test request headers
   */
  createAuthHeaders: (token: string = Factories.createToken()): Record<string, string> => ({
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  }),

  /**
   * Create admin auth headers
   */
  createAdminHeaders: (
    token: string = Factories.createToken(TEST_CONSTANTS.ADMIN_ID, TEST_CONSTANTS.WALLET_BTC_1, true)
  ): Record<string, string> => ({
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  }),

  /**
   * Create headers without auth
   */
  createBasicHeaders: (): Record<string, string> => ({
    'Content-Type': 'application/json',
  }),
};

/**
 * Mock Data Generators
 */
export const Mocks = {
  /**
   * Create mock UTXO list
   */
  createMockUTXOs: (count: number = 3) => {
    const utxos = [];
    for (let i = 0; i < count; i++) {
      utxos.push(
        Factories.createUTXO(`txid${i}${'0'.repeat(59)}`, i, TEST_CONSTANTS.AMOUNT_1_BTC)
      );
    }
    return utxos;
  },

  /**
   * Create mock price data
   */
  createMockPrices: () => ({
    BTC: 50000,
    ETH: 3000,
    USDC: 1.0,
  }),

  /**
   * Create mock loan array
   */
  createMockLoans: (count: number = 3) => {
    const loans = [];
    for (let i = 0; i < count; i++) {
      loans.push(
        Factories.createLoanResponse(
          `550e8400-e29b-41d4-a716-446655440002${String(i).padStart(2, '0')}`,
          `550e8400-e29b-41d4-a716-446655440001${String(i).padStart(2, '0')}`,
          TEST_CONSTANTS.USER_ID_1,
          TEST_CONSTANTS.AMOUNT_100_USDC,
          'active'
        )
      );
    }
    return loans;
  },
};

/**
 * Database Test Helpers
 */
export const Database = {
  /**
   * Clear all test data
   */
  clearTestData: async (): Promise<void> => {
    // TODO: Implement database cleanup
    // DELETE FROM loans
    // DELETE FROM vaults
    // DELETE FROM utxos
    // DELETE FROM users
  },

  /**
   * Seed test data
   */
  seedTestData: async (): Promise<void> => {
    // TODO: Implement test data seeding
    // Create test users
    // Create test vaults
    // Create test loans
  },

  /**
   * Create test user
   */
  createTestUser: async (
    userId: string = TEST_CONSTANTS.USER_ID_1,
    wallet: string = TEST_CONSTANTS.WALLET_BTC_1
  ): Promise<any> => {
    // TODO: Implement user creation in test database
    return { userId, wallet };
  },

  /**
   * Create test vault
   */
  createTestVault: async (
    vaultId: string = '550e8400-e29b-41d4-a716-446655440001',
    owner: string = TEST_CONSTANTS.USER_ID_1
  ): Promise<any> => {
    // TODO: Implement vault creation in test database
    return Factories.createVaultResponse(vaultId, owner);
  },

  /**
   * Create test loan
   */
  createTestLoan: async (
    loanId: string = '550e8400-e29b-41d4-a716-446655440002',
    vaultId: string = '550e8400-e29b-41d4-a716-446655440001'
  ): Promise<any> => {
    // TODO: Implement loan creation in test database
    return Factories.createLoanResponse(loanId, vaultId);
  },
};

/**
 * Express App Testing Helpers
 */
export const AppHelpers = {
  /**
   * Create test Express app
   */
  createTestApp: (): any => {
    // TODO: Return Express app instance configured for testing
    // Should have routes registered
    // Should have middleware configured
    return {};
  },

  /**
   * Reset test app state
   */
  resetTestApp: async (): Promise<void> => {
    // TODO: Reset app state between tests
  },
};

/**
 * Timing Helpers
 */
export const Timing = {
  /**
   * Measure function execution time
   */
  measureTime: async (fn: () => Promise<any>): Promise<{ result: any; duration: number }> => {
    const start = Date.now();
    const result = await fn();
    const duration = Date.now() - start;
    return { result, duration };
  },

  /**
   * Assert execution time is within limit
   */
  assertMaxTime: (duration: number, maxMs: number): void => {
    if (duration > maxMs) {
      throw new Error(`Execution took ${duration}ms, exceeds limit of ${maxMs}ms`);
    }
  },

  /**
   * Wait for specified duration
   */
  wait: (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms)),
};

/**
 * Error Testing Helpers
 */
export const ErrorHelpers = {
  /**
   * Assert error is thrown
   */
  assertThrows: async (fn: () => Promise<any>, expectedCode?: string): Promise<AppError> => {
    try {
      await fn();
      throw new Error('Expected function to throw');
    } catch (error) {
      if (error instanceof AppError) {
        if (expectedCode && error.code !== expectedCode) {
          throw new Error(`Expected error code ${expectedCode}, got ${error.code}`);
        }
        return error;
      }
      throw error;
    }
  },

  /**
   * Assert error has required properties
   */
  assertErrorStructure: (error: any): void => {
    expect(error).toHaveProperty('code');
    expect(error).toHaveProperty('message');
    expect(error).toHaveProperty('statusCode');
    expect(error).toHaveProperty('details');
  },
};
