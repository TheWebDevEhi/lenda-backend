# Lenda: Non-Custodial BRC-20 Lending Platform

A trustless Bitcoin DeFi lending platform allowing users to deposit BRC-20 tokens as collateral and receive USDC loans on the Arbitrum network. The platform is built on the Midl.xyz Bitcoin execution environment with 2-of-3 multisig vault architecture.

## Architecture Overview

### Key Components

1. **Backend Service** (`packages/backend/`)
   - Main Node.js server handling vault creation, loan issuance, and collateral management
   - Bitcoin monitoring via Midl RPC
   - Arbitrum listener for repayment detection
   - Liquidation engine with continuous LTV monitoring
   - PostgreSQL database with PgBouncer

2. **Auditor Microservice** (`packages/auditor/`)
   - Isolated Node.js microservice holding Key C (third multisig key)
   - Independent liquidation verification
   - JWT-authenticated endpoints
   - No access to main platform database

### Key Architecture Principles

- **Trustless Design**: 2-of-3 multisig vaults (User Key A, Backend Key B, Auditor Key C)
- **No Single Point of Failure**: Key B and Key C on separate servers
- **Chain Linking**: Loan records reference both Bitcoin UTXO and Arbitrum transaction
- **Replay Protection**: Spent UTXO registry prevents double-spending
- **Independent Verification**: Auditor independently verifies liquidation conditions

## Project Structure

```
lenda/
├── packages/
│   ├── backend/           # Main lending platform backend
│   │   ├── src/
│   │   │   ├── core/      # Core vault and PSBT operations
│   │   │   ├── services/  # Business logic services
│   │   │   ├── database/  # PostgreSQL schema and migrations
│   │   │   └── utils/     # Helper utilities
│   │   └── tests/
│   └── auditor/           # Isolated auditor microservice
│       ├── src/
│       └── tests/
└── README.md
```

## Technology Stack

### Backend

- **Bitcoin**: `@midl-xyz/midl-js-core`, `bitcoinjs-lib`
- **EVM**: `ethers.js`
- **Database**: `pg` (PostgreSQL)
- **Price Feeds**: `@pythnetwork/price-service-client`
- **Scheduling**: `node-cron`
- **Testing**: `jest`, `supertest`
- **Configuration**: `dotenv`

### Auditor

- **Express**: REST API framework
- **Bitcoin**: `@midl-xyz/midl-js-core`, `bitcoinjs-lib`
- **Authentication**: `jsonwebtoken`

## Getting Started

### Prerequisites

- Node.js >= 18
- Yarn >= 1.22
- PostgreSQL 14+
- Bitcoin Testnet or Midl Testnet funds

### Installation

```bash
yarn install
```

### Environment Configuration

Create `.env` files in both `packages/backend` and `packages/auditor`:

**Backend (.env)**

```
# Bitcoin
MIDL_RPC_URL=https://rpc.midl.xyz
MIDL_API_KEY=your_api_key

# Arbitrum
ARBITRUM_RPC_URL=https://sepolia-rollup.arbitrum.io/rpc
USDC_TOKEN_ADDRESS=0xaf88d065e77c8cC2239327C5EDb3A432268e5831
ARBITRUM_PRIVATE_KEY=your_private_key

# Database
DATABASE_URL=postgresql://user:password@localhost:5432/lenda

# Pyth
PYTH_PRICE_SERVICE_URL=https://hermes.pyth.network

# Admin
MAX_LTV_PERCENT=70

# Auditor
AUDITOR_API_URL=http://auditor-service:3001
AUDITOR_JWT_SECRET=your_shared_secret
```

**Auditor (.env)**

```
# Bitcoin
MIDL_RPC_URL=https://rpc.midl.xyz

# Pyth
PYTH_PRICE_SERVICE_URL=https://hermes.pyth.network

# Server
PORT=3001
JWT_SECRET=your_shared_secret
```

### Development

```bash
# Start backend in development mode
yarn backend:dev

# Start auditor in development mode
yarn auditor:dev

# Run all tests
yarn test
```

## REST API

Phase 2 introduces a comprehensive REST API layer with 18+ endpoints:

### Quick Links

- **[API Endpoints Documentation](./docs/API_ENDPOINTS.md)** - Complete endpoint specifications with examples
- **[Testing Guide](./docs/TESTING_GUIDE.md)** - Local testing workflow and cURL examples
- **[Phase 2 Completion Summary](./docs/PHASE_2_COMPLETE.md)** - Detailed implementation notes

### API Base URL

```
http://localhost:3000/api
```

### Key Endpoints

**Authentication**

- `POST /api/auth/login` - Wallet signature authentication
- `POST /api/auth/verify` - Token verification

**Vaults**

- `POST /api/vaults` - Create 2-of-3 multisig vault
- `GET /api/vaults/:vaultId` - Get vault details
- `GET /api/vaults/:vaultId/utxos` - List vault's UTXOs
- `GET /api/vaults/user/:userId` - List user's vaults

**Loans**

- `POST /api/loans` - Request a loan
- `GET /api/loans/:loanId` - Get loan details
- `GET /api/loans/user/:userId` - List user's loans
- `POST /api/loans/:loanId/release-collateral` - Release collateral after repayment
- `GET /api/loans/:loanId/liquidations` - View liquidation events

**Admin**

- `GET /api/admin/config` - Get platform configuration
- `PATCH /api/admin/config` - Update configuration
- `GET /api/admin/stats` - Get system statistics
- `GET /api/admin/health` - Health check

### Authentication

All endpoints (except `/api/auth/login`) require JWT bearer token:

```bash
Authorization: Bearer <JWT_TOKEN>
```

Admin endpoints require admin privileges.

### Example Request

```bash
# Login to get token
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "wallet": "0x...",
    "signature": "0x...",
    "message": "Sign this message",
    "timestamp": 1705316400
  }'

# Use token to create vault
curl -X POST http://localhost:3000/api/vaults \
  -H "Authorization: Bearer <TOKEN>" \
  -d '{
    "publicKeyA": "0279be6...",
    "publicKeyB": "02c6047...",
    "publicKeyC": "02f9308..."
  }'
```

For detailed usage, see [Testing Guide](./docs/TESTING_GUIDE.md)

## Development Status

### Phase 1: Core Infrastructure ✅ Complete

- [x] Database schema and migrations (12+ tables)
- [x] Vault creation and 2-of-3 multisig management
- [x] PSBT building and signing utilities
- [x] Bitcoin Watcher service (30-second polling)
- [x] UTXO tracking and BRC-20 verification
- [x] Loan management services
- [x] Price feed integration (Pyth Network)
- [x] EVM repayment listener
- [x] Liquidation engine with LTV monitoring
- [x] Auditor microservice with independent verification
- [x] Comprehensive documentation

### Phase 2: REST API Layer ✅ Complete

- [x] JWT authentication and token management
- [x] Request validation with patterns
- [x] Error handling middleware
- [x] DTO/Type definitions for all endpoints
- [x] **Vault routes** (create, get, list UTXOs)
- [x] **Loan routes** (create, get, list, release collateral, view liquidations)
- [x] **Admin routes** (config, stats, health)
- [x] **Auth routes** (login, verify, refresh)
- [x] Global error handler integration
- [x] API endpoint documentation (500+ lines)
- [x] Testing & integration guide

### Phase 3: Testing & Quality (Next)

- [ ] Unit tests (80%+ coverage)
- [ ] Integration tests for core workflows
- [ ] E2E tests for critical paths
- [ ] Load testing and performance baselines
- [ ] Security audit and hardening

### Phase 4: Advanced Features (Future)

- [ ] WebSocket support for real-time updates
- [ ] Batch operations and advanced filtering
- [ ] Token refresh mechanism
- [ ] Rate limiting and DDoS protection
- [ ] API versioning (v1, v2, etc.)
- [ ] Webhook notifications
- [ ] Export functionality (CSV/JSON)

## Security Considerations

- All PSBTs enforce `SIGHASH_ALL` signature commitment
- Replay attacks prevented via spent UTXO registry
- Key sharding: Key B and Key C on separate infrastructure
- Auditor independent verification before liquidation
- JWT token rotation for inter-service communication
- Strict TypeScript with no implicit any

## Testing

```bash
# Run all tests
yarn test

# Run backend tests only
yarn test:backend

# Run auditor tests only
yarn test:auditor
```

## Production Deployment

See deployment guides in `docs/` (to be added)

## License

Proprietary - All Rights Reserved

## Support

For issues and inquiries, contact the development team.
