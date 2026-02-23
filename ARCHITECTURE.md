# Architecture & Design Document

## Overview

Lenda is a non-custodial Bitcoin DeFi lending platform with a sophisticated 2-of-3 multisig security model. This document describes the complete architecture, data flow, and security mechanisms.

## System Architecture

### High-Level Components

```
┌─────────────┐           ┌──────────────┐           ┌────────────────┐
│   Bitcoin   │           │  Main Backend│           │    Arbitrum    │
│  (Vaults)   │◄────────►│   Platform   │◄────────►│  (USDC Loans)  │
│ (2-of-3 MS) │           │   Server     │           │                │
└─────────────┘           └──────────────┘           └────────────────┘
       ▲                            ▲                        ▲
       │                            │                        │
       └────────────────────────────┼────────────────────────┘
                                    │
                    PostgreSQL Database (PgBouncer)
                                    │
                    ┌───────────────┴───────────────┐
                    │                               │
            ┌───────▼────────┐         ┌────────────▼────────┐
            │  Auditor       │         │  Background Jobs    │
            │  Microservice  │         │  (Cron)             │
            │  (Key C)       │         │  - Liquidation      │
            │  (Isolated)    │         │  - Watcher          │
            └────────────────┘         │  - Repayment Listener
                                       └────────────────────┘
```

### Key Components

#### 1. Main Backend Server

The central orchestration server that runs the primary business logic:

- **Vault Management**: Creates and tracks 2-of-3 multisig vaults
- **Loan Issuance**: Calculates collateral value and issues USDC on Arbitrum
- **PSBT Orchestration**: Builds and coordinates signing of Bitcoin transactions
- **Database Interface**: Manages all persistent state
- **Service Coordination**: Manages interactions between services

#### 2. Bitcoin Layer

Handles all Bitcoin-specific operations:

- **Vault Addresses**: 2-of-3 multisig P2WSH addresses
- **Asset Tracking**: BRC-20 inscriptions and UTXO management
- **Transaction Building**: Creates PSBTs for collateral movements
- **Network Monitoring**: Watches for deposits and confirmations

#### 3. Arbitrum/EVM Layer

Handles USDC loan operations:

- **USDC Contract Interaction**: ERC20 transfers
- **Repayment Detection**: Monitors for incoming USDC transfers
- **Gas Management**: Calculates and pays transaction fees
- **Balance Tracking**: Monitors available USDC for issuance

#### 4. Auditor Microservice

Independent security service running on separate infrastructure:

- **Key C Custody**: Holds the third multisig key only
- **Liquidation Verification**: Independently verifies liquidation conditions
- **PSBT Co-signing**: Signs liquidation PSBTs after verification
- **No Database Access**: Cannot access main platform database
- **Isolated Network**: No shared infrastructure with main server

#### 5. PostgreSQL Database

Central data store with PgBouncer for connection pooling:

Tables:

- `user_accounts`: User registration data
- `vaults`: Vault definitions and scripts
- `utxos`: UTXO tracking
- `brc20_inscriptions`: BRC-20 token data
- `loans`: Active loans and status
- `liquidation_events`: Liquidation attempts and outcomes
- `psbt_history`: Audit trail of all PSBTs
- `spent_utxo_registry`: Replay attack prevention
- `platform_config`: Runtime configuration
- `audit_logs`: Comprehensive audit trail

#### 6. Background Services

**Bitcoin Watcher**

- Polls vault addresses every 30 seconds
- Tracks new UTXOs and confirmations
- Updates loan confirmation counts

**Repayment Listener**

- Listens for USDC transfer events on Arbitrum
- Matches incoming transfers to loans
- Triggers collateral release flow

**Liquidation Engine**

- Runs every 5 minutes (configurable)
- Monitors LTV ratios for all active loans
- Triggers liquidation when LTV exceeds threshold
- Coordinates with Auditor for verification

## Security Architecture

### 2-of-3 Multisig Scheme

Every vault is a 2-of-3 multisig requiring 2 of 3 signatures to move collateral:

**Key A** (User Key)

- Stored in user's browser wallet (UniSat or Xverse)
- User has sole custody - never shared with platform
- Required for: Collateral release after repayment
- Cannot access alone

**Key B** (Platform Key)

- Stored on main backend server
- Managed by platform operators
- Required for: All Bitcoin transactions
- Cannot access alone

**Key C** (Auditor Key)

- Stored on isolated auditor microservice
- Held by independent auditor
- Required for: Liquidation transactions only
- Cannot access alone

### Transaction Signing Flows

#### Collateral Release (User Repaylemt)

```
User Repays USDC on Arbitrum
         ↓
Repayment Listener detects event
         ↓
Backend marks loan as repaid
         ↓
Backend builds PSBT (collateral → user)
         ↓
Backend signs with Key B
         ↓
PSBT sent to user's wallet
         ↓
User co-signs with Key A
         ↓
PSBT finalized and broadcast
         ↓
Collateral returns to user
```

#### Liquidation (Emergency)

```
LTV > MAX_LTV_PERCENT
         ↓
Liquidation Engine detects condition
         ↓
Backend verifies with Pyth independently
         ↓
Backend builds PSBT (collateral → liquidation address)
         ↓
Backend signs with Key B
         ↓
PSBT sent to Auditor via JWT-authenticated API
         ↓
Auditor independently verifies LTV condition
         ↓
Auditor queries Pyth independently
         ↓
Auditor co-signs with Key C
         ↓
Backend finalizes and broadcasts
         ↓
Collateral liquidated
```

### Replay Attack Prevention

A spent UTXO registry tracks all spent UTXOs:

```
Before building PSBT:
1. Check if UTXO.txid:vout in spent_utxo_registry
2. If yes → Reject (already spent)
3. If no → Proceed

After PSBT finalized and broadcast:
1. Record UTXO as spent in registry
2. Store spending transaction ID
3. Prevent future use of same UTXO
```

### LTV Management

**LTV at Issuance**

- Stored in loan record at time of creation
- Snapshot of MAX_LTV_PERCENT
- Never changes for that loan

**Current LTV**

- Recalculated continuously by Liquidation Engine
- Formula: `(Loan Value USD) / (Collateral Value USD) × 100`
- Updated every 5 minutes

**Liquidation Trigger**

```
if (Loan Value USD > Collateral Value USD × (MAX_LTV_PERCENT / 100))
  → Liquidation eligible
```

**Configuration Updates**

- MAX_LTV_PERCENT changes apply only to new loans
- Existing loans keep their issuance LTV
- Prevents retroactive liquidations

## Data Flow

### Loan Creation Flow

```
1. User requests vault
2. Backend generates public keys (A, B, C)
3. Backend creates 2-of-3 multisig vault address
4. Vault address shown to user
5. User sends BRC-20 to vault

6. Bitcoin Watcher detects UTXO
7. Backend records UTXO in database
8. Watcher monitors for 6 confirmations

9. Once confirmed:
   - Backend fetches price from Pyth
   - Calculates: MaxLoan = CollateralValue × (MAX_LTV_PERCENT/100)
   - User specifies amount ≤ MaxLoan
   - Backend issues USDC on Arbitrum
   - Loan record created in database
10. Loan is now active
```

### Repayment Flow

```
1. User sends USDC to repayment address on Arbitrum
2. Repayment Listener detects transfer
3. Listener matches amount to loan
4. Listener waits for 12 confirmations (DepositSecurityNote)
5. Backend marks loan as repaid
6. Backend builds PSBT for collateral release
7. PSBT signed 2-of-2 (Key A + Key B)
8. Collateral returned to user
9. Loan status = "repaid"
```

### Liquidation Flow

```
1. Liquidation Engine runs (every 5 min)
2. For each active loan:
   - Fetch current price from Pyth
   - Calculate current LTV
   - Check: Loan Value > Collateral Value × (LTV_at_issue/100)?
3. If yes → Start liquidation:
   - Create liquidation event record
   - Build liquidation PSBT
   - Sign with Key B
   - Send to Auditor via API
4. Auditor receives request:
   - Verifies JWT token
   - Independently fetches Pyth price
   - Recalculates LTV independently
   - If verified → Signs with Key C
   - Returns signed PSBT
5. Backend receives signed PSBT:
   - Finalizes (now has 2 signatures)
   - Broadcasts to Bitcoin network
6. Transaction confirmed:
   - Collateral moved to liquidation address
   - Loan status = "liquidated"
   - Liquidation event marked complete
```

## Database Schema

### Core Tables

**Vaults**

- Stores 2-of-3 multisig vault definitions
- Contains witness script and redeem script
- Links users to their vault addresses

**Loans**

- Active loan records
- Tracks collateral UTXO reference
- Stores LTV at issuance (immutable)
- Tracks confirmation status

**UTXOs**

- All Bitcoin UTXOs tracked
- Spent/unspent status
- Connected to BRC-20 inscriptions

**Liquidation Events**

- Records of all liquidation attempts
- Status tracking through signing process
- Error logging for debugging

**Spent UTXO Registry**

- Cryptographic proof of spent UTXOs
- Prevents replay attacks
- Stores spending transaction ID

## Security Considerations

### Key Separation

- Key A: Never on platform servers (user's wallet)
- Key B: Only on main backend server
- Key C: Only on auditor microservice
- No key exists in multiple places

### Network Isolation

- Main backend and Auditor: Separate servers
- Separate databases (Auditor has no DB access)
- Communication: JWT-secured REST API only
- No direct database connections between services

### Cryptographic Commitments

- All PSBTs use SIGHASH_ALL
- Each signature commits to exact inputs/outputs
- No partial modifications possible post-signing
- Double-spend impossible due to UTXO model

### Audit Trail

- All PSBT operations logged in psbt_history
- Liquidation events tracked with timestamps
- User actions recorded in audit_logs
- Spent UTXO registry immutable

## Deployment Considerations

### Bitcoin Network

- Testnet: Development and testing
- Signet: Staging
- Mainnet: Production (when ready)

### Arbitrum Network

- Arbitrum Sepolia: Development/staging
- Arbitrum One: Production

### Database

- Minimum: PostgreSQL 14
- PgBouncer for connection pooling
- Read replicas for monitoring queries
- Encrypted backups

### Scalability

- Horizontal scaling via service replication
- Auditor: Single instance (security critical)
- Backend: Multiple instances behind load balancer
- Database: Connection pooling handles 100s of concurrent connections

## Testing Strategy

### Unit Tests

- Utility functions (Bitcoin, formatting)
- Service logic (vault creation, LTV calculation)
- PSBT construction and validation

### Integration Tests

- Full loan creation flow
- Bitcoin and Arbitrum coordination
- Liquidation simulation

### E2E Tests

- Complete user journeys
- Network interaction simulation
- Failure scenario handling

## Future Enhancements

1. **Multi-collateral**: Support multiple BRC-20 tokens simultaneously
2. **Portfolio liquidation**: Liquidate specific collateral rather than entire vault
3. **Governance**: DAO-controlled parameter updates
4. **Insurance pool**: Protect against edge case losses
5. **Flash loans**: Atomic operations across chains
6. **AMM integration**: Swap collateral before liquidation
