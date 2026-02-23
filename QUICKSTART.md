# Getting Started Guide

## Quick Start (Development)

### 1. Prerequisites

- Node.js 18+
- PostgreSQL 14+
- Git

### 2. Clone and Setup

```bash
# Navigate to the project
cd lenda

# Install dependencies
yarn install
```

### 3. Configure Environment

```bash
# Backend
cp packages/backend/.env.example packages/backend/.env
# Edit packages/backend/.env with your values

# Auditor
cp packages/auditor/.env.example packages/auditor/.env
# Edit packages/auditor/.env with your values
```

### 4. Setup Database

```bash
# Start PostgreSQL (if not running)
# macOS: brew services start postgresql
# Ubuntu: sudo service postgresql start

# Create database and user
createdb lenda_db
createuser lenda_user -P

# Run migrations
cd packages/backend
yarn migrate:latest
```

### 5. Start Services

```bash
# Terminal 1 - Backend
cd packages/backend
yarn dev

# Terminal 2 - Auditor (in new terminal)
cd packages/auditor
yarn dev
```

Services will start:

- Backend: http://localhost:3000
- Auditor: http://localhost:3001

## Project Structure Overview

```
lenda/
├── README.md                 # Project overview
├── ARCHITECTURE.md           # Detailed architecture docs
├── API.md                    # API reference
├── DEPLOYMENT.md             # Deployment guide
│
├── packages/
│   ├── backend/              # Main lending platform
│   │   ├── src/
│   │   │   ├── core/         # Core vault & PSBT operations
│   │   │   ├── services/     # Business logic services
│   │   │   ├── database/     # Schema & connection manager
│   │   │   ├── utils/        # Helper utilities
│   │   │   └── index.ts      # Entry point
│   │   ├── tests/            # Jest test suites
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   └── auditor/              # Independent auditor microservice
│       ├── src/
│       │   ├── index.ts      # Express server
│       │   ├── auditor-service.ts
│       │   └── logger.ts
│       ├── tests/
│       ├── package.json
│       └── tsconfig.json
│
└── README.md
```

## Core Concepts

### Vault Architecture

Every user gets a **2-of-3 multisig vault**:

- **Key A**: User's key (stored in their wallet - UniSat/Xverse)
- **Key B**: Platform's key (backend server)
- **Key C**: Auditor's key (isolated auditor server)

Any **2 of 3 keys** required to move collateral. No single party can act alone.

### Loan Flow

```
1. User deposits BRC-20 to vault → Bitcoin Watcher detects
2. Price fetched from Pyth → Max loan calculated
3. User requests USDC → Backend issues on Arbitrum
4. Loan is active and tracked
5. User repays USDC → Collateral released (2-of-2 signed: A+B)
6. OR LTV exceeds limit → Liquidation triggered (2-of-2 signed: B+C)
```

### Key Files

**Backend:**

- `src/core/vault.ts` - 2-of-3 multisig vault creation
- `src/core/psbt.ts` - PSBT building and signing
- `src/services/loan.ts` - Loan lifecycle management
- `src/services/liquidation-engine.ts` - LTV monitoring
- `src/services/watcher.ts` - Bitcoin monitoring
- `src/services/repayment-listener.ts` - Arbitrum monitoring

**Auditor:**

- `src/index.ts` - Express API server
- `src/auditor-service.ts` - Liquidation verification & co-signing

## Running Tests

```bash
# All tests
yarn test

# Backend tests only
yarn test:backend

# Watch mode
yarn test:backend --watch

# Coverage report
yarn test:backend --coverage
```

## Common Tasks

### Create a Vault

```typescript
import { VaultService } from "./services/core/vault";

const vaultService = new VaultService();
const vault = await vaultService.createVault(
  userId,
  userPublicKeyA,
  platformPublicKeyB,
  auditorPublicKeyC,
);
```

### Check Loan Status

```typescript
import { LoanService } from "./services/loan";

const loanService = new LoanService();
const loan = await loanService.getLoan(loanId);

console.log(`LTV: ${loan.currentLtvPercent}%`);
console.log(`Status: ${loan.status}`);
```

### Query Active Loans

```typescript
const activeLoans = await loanService.getActiveLoans();
console.log(`${activeLoans.length} active loans`);
```

## Environment Variables

### Essential (must set)

```
MIDL_RPC_URL          # Bitcoin RPC endpoint
ARBITRUM_RPC_URL      # Arbitrum RPC endpoint
ARBITRUM_PRIVATE_KEY  # Platform's Arbitrum wallet key
DATABASE_URL          # PostgreSQL connection string
AUDITOR_JWT_SECRET    # Shared secret between services
```

### Optional (defaults provided)

```
USDC_TOKEN_ADDRESS          # Defaults to mainnet USDC
MAX_LTV_PERCENT             # Defaults to 70%
LIQUIDATION_CHECK_INTERVAL  # Defaults to 5 minutes
LOG_LEVEL                   # Defaults to 'info'
```

## Troubleshooting

### Database Connection Failed

```bash
# Check PostgreSQL is running
psql -U lenda_user -d lenda_db -c "SELECT 1"

# Check DATABASE_URL format
# Should be: postgresql://user:password@localhost:5432/lenda_db
```

### PSBT Compilation Error

```bash
# Reinstall bitcoinjs-lib
yarn add bitcoinjs-lib@latest
yarn build
```

### Auditor JWT Token Invalid

```bash
# Verify AUDITOR_JWT_SECRET matches on both services
grep AUDITOR_JWT_SECRET packages/backend/.env
grep JWT_SECRET packages/auditor/.env

# They should be identical
```

### Bitcoin Watcher Not Finding UTXOs

```bash
# Test Midl RPC connection
curl https://testnet-rpc.midl.xyz \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"getblockchaininfo","params":[],"id":1}'

# Check vault address is correct
```

## Next Steps

1. **Read the Architecture** → [ARCHITECTURE.md](./ARCHITECTURE.md)
2. **API Reference** → [API.md](./API.md)
3. **Deployment** → [DEPLOYMENT.md](./DEPLOYMENT.md)
4. **Create your first vault** → See "Create a Vault" section above

## Development Best Practices

### Code Style

- Use TypeScript strict mode
- No `any` types (use `unknown` and type guard)
- Functions should have JSDoc comments
- 100+ line files should be split

### Commits

```bash
# Use descriptive commit messages
git commit -m "feat: add liquidation verification endpoint"
git commit -m "fix: handle PSBT signature edge case"
git commit -m "test: add vault creation test suite"
```

### Testing

- Unit test utility functions
- Integration test service interactions
- E2E test full user flows
- Aim for >70% code coverage

## Support & Questions

- Check [ARCHITECTURE.md](./ARCHITECTURE.md) for design details
- Check [API.md](./API.md) for endpoint documentation
- Review test files for usage examples
- Check logs with: `tail -f logs/backend.log`

## Security Notes

🔐 **NEVER**:

- Commit `.env` files
- Share private keys
- Use the same JWT secret in dev and prod
- Run protocol modifications in production
- Liquidate without Auditor verification

✅ **ALWAYS**:

- Use HTTPS in production
- Rotate secrets regularly
- Keep backups encrypted
- Monitor logs for errors
- Verify Auditor responses independently

## Production Checklist

Before going to mainnet:

- [ ] All tests passing (100% coverage)
- [ ] Code reviewed by 2+ engineers
- [ ] Security audit completed
- [ ] Database backups configured
- [ ] Monitoring and alerting setup
- [ ] Disaster recovery plan tested
- [ ] Keys managed by secure system (Vault/KMS)
- [ ] HTTPS enabled everywhere
- [ ] Rate limiting configured
- [ ] Load testing completed
