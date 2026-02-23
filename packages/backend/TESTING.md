# Lenda Backend Testing Strategy

## Overview

This document outlines the comprehensive testing strategy for the Lenda backend, covering unit tests, integration tests, security tests, and performance tests.

## Test Structure

```
tests/
├── api/                          # REST API tests
│   ├── auth.test.ts             # JWT authentication tests
│   ├── validation.test.ts       # Input validation tests
│   ├── errors.test.ts           # Error handling tests
│   └── routes/
│       ├── vaults.test.ts       # Vault endpoint tests
│       ├── loans.test.ts        # Loan endpoint tests
│       ├── admin.test.ts        # Admin endpoint tests
│       └── auth.test.ts         # Auth endpoint tests
├── services/                     # Business logic tests
│   ├── vault.test.ts            # VaultService tests
│   ├── loan.test.ts             # LoanService tests
│   ├── collateral.test.ts       # CollateralService tests
│   ├── liquidation.test.ts      # LiquidationService tests
│   └── bitcoin.test.ts          # BitcoinService tests
├── database/                     # Database layer tests
│   ├── connection.test.ts       # Connection pooling tests
│   ├── transactions.test.ts     # Transaction handling tests
│   └── migrations.test.ts       # Migration tests
├── integration/                  # Workflow tests
│   ├── workflows.test.ts        # End-to-end user workflows
│   ├── bitcoin.test.ts          # Bitcoin integration
│   └── ethereum.test.ts         # Ethereum integration
├── security/                     # Security tests
│   └── security.test.ts         # Vulnerability checks
└── performance/                  # Performance tests
    └── performance.test.ts      # Performance benchmarks
```

## Test Categories

### 1. Unit Tests (API Layer)

**File**: `tests/api/`

**Purpose**: Test individual API components in isolation

**Coverage**:

- Authentication (JWT generation, validation, expiry)
- Validation patterns (Bitcoin, Ethereum, UUID, etc.)
- Error handling and error types
- Request/response types

**Key Test Files**:

- `auth.test.ts` - 475 lines, 20+ test cases
- `validation.test.ts` - 320 lines, 40+ test cases
- `errors.test.ts` - 280 lines, 35+ test cases
- `routes/vaults.test.ts` - 220 lines, 20+ test cases

**Running Unit Tests**:

```bash
npm test -- tests/api/
```

### 2. Service Layer Tests

**File**: `tests/services/`

**Purpose**: Test business logic in isolation from database/API

**Coverage**:

- VaultService logic (creation, validation, address generation)
- LoanService logic (creation, repayment, status tracking)
- CollateralService (UTXO management, balance calculations)
- LiquidationService (LTV calculations, liquidation triggers)
- BitcoinService (transaction signing, PSBT handling)

**Running Service Tests**:

```bash
npm test -- tests/services/
```

### 3. Route Integration Tests

**File**: `tests/api/routes/`

**Purpose**: Test complete request/response flow through API

**Coverage**:

- Vault endpoints (POST /vaults, GET /vaults/:id, etc.)
- Loan endpoints (POST /loans, GET /loans/:id, etc.)
- Admin endpoints (GET /admin/stats, POST /admin/config, etc.)
- Auth endpoints (POST /auth/login, POST /auth/verify, etc.)

**Running Route Tests**:

```bash
npm test -- tests/api/routes/
```

### 4. Database Tests

**File**: `tests/database/`

**Purpose**: Test database layer functionality

**Coverage**:

- Connection pooling (PgBouncer)
- Transaction handling (ACID properties)
- Query execution
- Migration verification

**Running Database Tests**:

```bash
npm test -- tests/database/
```

### 5. Workflow Integration Tests

**File**: `tests/integration/workflows.test.ts`

**Purpose**: Test complete user workflows end-to-end

**Test Scenarios**:

- Vault creation workflow
- Loan creation workflow
- Loan repayment workflow
- Liquidation workflow
- Error recovery workflows
- Multi-vault user workflows
- Concurrent request handling

**Running Integration Tests**:

```bash
npm test -- tests/integration/
```

### 6. Security Tests

**File**: `tests/security/security.test.ts`

**Purpose**: Test for common vulnerabilities and security issues

**Coverage**:

- SQL injection prevention
- XSS prevention
- CSRF protection
- Rate limiting
- Input validation
- Authentication bypass attempts
- Authorization checks
- Session security
- API security headers
- Cryptographic security
- Data protection
- Audit logging

**Key Security Tests**:

- SQL Injection: Reject malicious SQL in parameters
- XSS: Escape HTML and validate input
- CSRF: Require valid tokens for state-changing operations
- Rate Limiting: Enforce request limits per user/IP
- Auth: Reject invalid tokens and enforce password complexity
- Authorization: Prevent cross-user access
- Headers: Include security headers in responses
- Logging: Don't log sensitive data

**Running Security Tests**:

```bash
npm test -- tests/security/
```

### 7. Performance Tests

**File**: `tests/performance/performance.test.ts`

**Purpose**: Test performance requirements and identify bottlenecks

**Coverage**:

- API response times (100-500ms depending on endpoint)
- Database query performance
- Index effectiveness
- Memory usage
- Connection pooling
- Caching strategy
- Concurrent load handling (100-1000 concurrent requests)
- Query optimization (N+1 prevention)
- Batch operations
- Background job performance

**Performance Targets**:

- Auth endpoints: < 100ms
- Vault endpoints: < 200ms
- Loan endpoints: < 300ms
- Admin endpoints: < 500ms
- Database queries: < 50ms per query
- 100 concurrent requests: < 1s response time
- 1000 concurrent requests: < 5s response time

**Running Performance Tests**:

```bash
npm test -- tests/performance/
```

## Running Tests

### Run All Tests

```bash
npm test
```

### Run Specific Test File

```bash
npm test -- tests/api/auth.test.ts
```

### Run Tests Matching Pattern

```bash
npm test -- --testNamePattern="JWT"
```

### Run Tests in Watch Mode

```bash
npm test -- --watch
```

### Run Tests with Coverage Report

```bash
npm test -- --coverage
```

### Run Tests with Verbose Output

```bash
npm test -- --verbose
```

### Generate Coverage Report

```bash
npm test -- --coverage --coverageReporters=html
# Open coverage/index.html in browser
```

## Coverage Requirements

**Global Coverage Thresholds** (configured in `jest.config.js`):

- Branches: 70%
- Functions: 70%
- Lines: 70%
- Statements: 70%

**Files Excluded from Coverage**:

- `**/*.d.ts` (TypeScript definitions)
- `src/index.ts` (entry point - covered by integration tests)

**Coverage Improvement Strategy**:

1. Run `npm test -- --coverage` to identify gaps
2. View detailed report: `coverage/index.html`
3. Add tests for uncovered branches and functions
4. Rerun coverage to verify improvement

## Test Data and Fixtures

### Test Constants (Defined in each test file)

**Authentication**:

```typescript
const testUserId = "550e8400-e29b-41d4-a716-446655440001";
const testWallet = "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq";
const testSecret = "test-secret-key-32-chars-minimum!!";
```

**Bitcoin Addresses**:

```typescript
const validSegwitAddresses = ["bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4"];
const validLegacyAddresses = ["1A1z7agoat2YzNyWeCHqXvCq9vQb3PBbDb"];
const validMultisigAddresses = ["3J98t1WpEZ73CNmYviecrnyiWrnqRhWNLy"];
```

**Ethereum Addresses**:

```typescript
const validEthAddresses = ["0x1234567890123456789012345678901234567890"];
const invalidEthAddresses = ["0x123", "not-an-address"];
```

### Database Seeding

Tests use in-memory database or test database:

- Use `migrations/` to set up schema
- Use fixture factories for test data
- Clean up after each test with `afterEach()`

Example:

```typescript
beforeEach(async () => {
  await db.migrate();
  testVault = await createTestVault();
});

afterEach(async () => {
  await db.cleanup();
});
```

## Mocking Strategy

### External Services

**Bitcoin Node**: Use Jest mocks

```typescript
jest.mock('../services/bitcoin', () => ({
  getUTXOs: jest.fn().mockResolvedValue([...]),
  broadcastTx: jest.fn().mockResolvedValue('txid'),
}));
```

**Ethereum Node**: Use Jest mocks

```typescript
jest.mock('../services/ethereum', () => ({
  getPrice: jest.fn().mockResolvedValue(50000),
  getLogs: jest.fn().mockResolvedValue([...]),
}));
```

**Database**: Use test database or in-memory SQLite for unit tests

### Express App Mocking

```typescript
import request from 'supertest';
import app from '../src/index';

const response = await request(app)
  .post('/api/vaults')
  .set('Authorization', `Bearer ${token}`)
  .send({...});
```

## Test Naming Conventions

**Format**: `describe` blocks + `it` assertions

```typescript
describe("VaultService", () => {
  describe("createVault", () => {
    it("should create vault with valid parameters", () => {
      // TEST CODE
    });

    it("should reject invalid public keys", () => {
      // TEST CODE
    });
  });
});
```

**Naming Rules**:

- `describe`: What is being tested (class/function name)
- `describe` (nested): What aspect is being tested (method name)
- `it`: What should happen (expected behavior)

## Assertion Best Practices

**Good Assertions**:

```typescript
expect(result.statusCode).toBe(200);
expect(result).toHaveProperty("vaults");
expect(Array.isArray(result.vaults)).toBe(true);
expect(token.split(".")).toHaveLength(3);
```

**Poor Assertions**:

```typescript
expect(result).toBeTruthy(); // Too generic
expect(true).toBe(true); // Meaningless
expect(result).toBeDefined(); // Too vague
```

## Debugging Tests

### Run Single Test

```bash
npm test -- --testNamePattern="specific test name"
```

### Run Single Test File

```bash
npm test -- tests/api/auth.test.ts
```

### Debug Mode

```bash
node --inspect-brk ./node_modules/.bin/jest --runInBand
# Open chrome://inspect in Chrome
```

### Verbose Output

```bash
npm test -- --verbose
```

### Print Debug Statements

```typescript
console.log("Debug info:", data); // Will appear with --verbose
```

## CI/CD Integration

### GitHub Actions Example

```yaml
name: Tests
on: [push]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - uses: actions/setup-node@v2
        with:
          node-version: 18
      - run: npm ci
      - run: npm test -- --coverage
      - run: npm run lint
```

## Test Maintenance

### Regular Updates

- Update tests when API changes
- Update mocks when external services change
- Update fixtures when schema changes
- Review and fix failing tests immediately

### Test Review Checklist

- [ ] All new code has corresponding tests
- [ ] All tests pass locally
- [ ] Coverage threshold met (70%)
- [ ] No flaky tests (retry stability)
- [ ] Tests run in < 60 seconds total
- [ ] No hardcoded test data (use fixtures)
- [ ] Mocks are used for external services

## Performance Testing Guide

### Load Testing

```bash
# Using Apache Bench
ab -n 1000 -c 100 http://localhost:3000/api/health

# Using wrk
wrk -t4 -c100 -d30s http://localhost:3000/api/health
```

### Memory Profiling

```bash
node --expose-gc --inspect ./app.js
# Use Chrome DevTools to profile
```

### Database Query Analysis

```typescript
// Add timing logs
const start = Date.now();
const result = await db.query("SELECT ...");
const duration = Date.now() - start;
console.log(`Query took ${duration}ms`);
```

## Known Issues and Limitations

1. **Blockchain Integration**: Uses mocked Bitcoin/Ethereum nodes
   - Consider integration tests with testnet
   - Slow tests should be marked with `@slow` tag

2. **Concurrent Tests**: Some tests may have race conditions
   - Run with `--runInBand` if issues occur
   - Use proper test isolation

3. **External Dependencies**: Some tests depend on external services
   - Mock external services
   - May fail if services are down

## Future Test Enhancements

- [ ] End-to-end tests with real blockchain
- [ ] Load testing with k6 or similar
- [ ] Security scanning with OWASP ZAP
- [ ] Mutation testing to verify test quality
- [ ] Contract tests with external systems
- [ ] Chaos engineering tests
- [ ] Accessibility testing (if web UI added)

## References

- Jest Documentation: https://jestjs.io/
- Supertest Documentation: https://github.com/visionmedia/supertest
- Testing Best Practices: https://jestjs.io/docs/getting-started
- Express Testing Guide: https://expressjs.com/en/guide/testing.html
