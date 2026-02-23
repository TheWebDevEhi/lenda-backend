# Phase 2 Testing & Integration Guide

## Quick Start with Phase 2 API

This guide provides everything needed to test and integrate with the newly implemented Phase 2 REST API.

## Prerequisites

1. Node.js 18+
2. TypeScript compiler (`npm install -g typescript`)
3. PostgreSQL 14+ running locally
4. cURL or Postman for API testing

## Local Development Setup

### 1. Install Dependencies

```bash
cd packages/backend
npm install
```

### 2. Database Setup

```bash
# Create database
createdb lenda

# Run schema
psql lenda < src/database/schema.sql

# Verify tables
psql lenda -c "\dt"
```

### 3. Environment Configuration

Create `.env` file in `packages/backend/`:

```env
NODE_ENV=development
PORT=3000
LOG_LEVEL=debug

# Database
DATABASE_URL=postgresql://postgres:password@localhost:5432/lenda

# Bitcoin
BITCOIN_RPC_URL=http://localhost:18332
MIDL_RPC_URL=http://localhost:18332

# Arbitrum
ARBITRUM_RPC_URL=https://sepolia-rollup.arbitrum.io/rpc
ARBITRUM_USDC_ADDRESS=0x75faf114eafb1BDEAd53Fe293Cb3868F4CE9B4Aa
ARBITRUM_REPAYMENT_WALLET=0x742d35Cc6634C0532925a3b844Bc9e7595f42bE0

# Pyth Network
PYTH_NETWORK_URL=https://hermes.pyth.network

# JWT
JWT_SECRET=your-development-secret-key-min-32-chars

# Admin
ADMIN_WALLET=0x1234567890123456789012345678901234567890
AUDITOR_JWT_SECRET=auditor-secret-key-min-32-chars
AUDITOR_SERVICE_URL=http://localhost:3001

# Platform
MAX_LTV_PERCENT=80
LIQUIDATION_CHECK_INTERVAL_MINUTES=5
MIN_CONFIRMATIONS=6
```

### 4. Start the Server

```bash
npm run dev
```

Expected output:

```
[Backend] INFO: Initializing Lenda backend...
[Backend] INFO: Configuration loaded
[Backend] INFO: Database initialized
[Backend] INFO: Initializing services...
[Backend] INFO: Starting background services...
[Backend] INFO: Backend server running on port 3000
[Backend] INFO: Lenda backend ready
```

## API Testing Workflow

### Test 1: Authentication Flow

#### 1a. Login (Create Session)

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "wallet": "0x1234567890123456789012345678901234567890",
    "signature": "0x1234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890",
    "message": "Sign this message to prove wallet ownership",
    "timestamp": '$(date +%s)'
  }'
```

**Expected Response (201):**

```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiI1NTBlODQwMC1lMjliLTQxZDQtYTcxNi00NDY2NTU0NDAwMDAiLCJ3YWxsZXQiOiIweDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTIzNDU2Nzg5MDEyMzQ1Njc4OTAiLCJpc0FkbWluIjpmYWxzZSwiaWF0IjoxNzA1MzE2NDAwLCJleHAiOjE3MDc5MDg0MDB9.signature",
  "userId": "550e8400-e29b-41d4-a716-446655440000",
  "expiresIn": 2592000
}
```

Save the token for subsequent requests:

```bash
export TOKEN="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
```

#### 1b. Verify Token

```bash
curl -X POST http://localhost:3000/api/auth/verify \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"token": "'$TOKEN'"}'
```

---

### Test 2: Vault Management

#### 2a. Create a Vault

```bash
curl -X POST http://localhost:3000/api/vaults \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "publicKeyA": "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798",
    "publicKeyB": "02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7d91d92e47816a7b8",
    "publicKeyC": "02f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9"
  }'
```

**Expected Response (201):**

```json
{
  "vaultId": "660e8400-e29b-41d4-a716-446655440111",
  "vaultAddress": "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4",
  "publicKeyA": "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798",
  "publicKeyB": "02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7d91d92e47816a7b8",
  "publicKeyC": "02f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9",
  "createdAt": "2024-01-15T10:30:00.000Z"
}
```

Save vault ID:

```bash
export VAULT_ID="660e8400-e29b-41d4-a716-446655440111"
```

#### 2b. Get Vault Details

```bash
curl -X GET http://localhost:3000/api/vaults/$VAULT_ID \
  -H "Authorization: Bearer $TOKEN"
```

**Expected Response (200):**

```json
{
  "vaultId": "660e8400-e29b-41d4-a716-446655440111",
  "vaultAddress": "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4",
  "balance": "0",
  "publicKeyA": "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798",
  "publicKeyB": "02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7d91d92e47816a7b8",
  "publicKeyC": "02f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9",
  "createdAt": "2024-01-15T10:30:00.000Z"
}
```

#### 2c. List Vault UTXOs

```bash
curl -X GET "http://localhost:3000/api/vaults/$VAULT_ID/utxos?spent=false" \
  -H "Authorization: Bearer $TOKEN"
```

**Expected Response (200, initially empty):**

```json
{
  "utxos": [],
  "total": 0,
  "vaultAddress": "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4"
}
```

#### 2d. List User's Vaults

```bash
curl -X GET "http://localhost:3000/api/vaults/user/550e8400-e29b-41d4-a716-446655440000" \
  -H "Authorization: Bearer $TOKEN"
```

**Expected Response (200):**

```json
{
  "vaults": [
    {
      "vaultId": "660e8400-e29b-41d4-a716-446655440111",
      "vaultAddress": "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4",
      "publicKeyA": "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798",
      "publicKeyB": "02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7d91d92e47816a7b8",
      "publicKeyC": "02f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9",
      "createdAt": "2024-01-15T10:30:00.000Z"
    }
  ],
  "total": 1
}
```

---

### Test 3: Loan Management

#### 3a. Request a Loan

```bash
curl -X POST http://localhost:3000/api/loans \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "vaultId": "'$VAULT_ID'",
    "loanAmount": "1000000000",
    "arbitrumWallet": "0x1234567890123456789012345678901234567890"
  }'
```

**Expected Response (201, after sufficient collateral is added):**

```json
{
  "loanId": "770e8400-e29b-41d4-a716-446655440222",
  "vaultId": "660e8400-e29b-41d4-a716-446655440111",
  "status": "active",
  "loanAmount": "1000000000",
  "collateralValueUsd": 10000,
  "collateralAsset": "BTC",
  "ltvPercentAtIssuance": 80,
  "currentLtvPercent": 80,
  "confirmations": 0,
  "isConfirmed": false,
  "issuanceTxHash": "0x...",
  "createdAt": "2024-01-15T10:30:00.000Z"
}
```

Note: Will fail with `INSUFFICIENT_COLLATERAL` until testnet Bitcoin is sent to vault address.

#### 3b. Get Loan Details

```bash
curl -X GET http://localhost:3000/api/loans/770e8400-e29b-41d4-a716-446655440222 \
  -H "Authorization: Bearer $TOKEN"
```

**Expected Response (200):**

```json
{
  "loanId": "770e8400-e29b-41d4-a716-446655440222",
  "vaultId": "660e8400-e29b-41d4-a716-446655440111",
  "status": "active",
  "loanAmount": "1000000000",
  "collateralValueUsd": 10000,
  "collateralAsset": "BTC",
  "collateralUtxo": "550e8400-e29b-41d4-a716-446655440000",
  "collateralAmount": "250000000",
  "arbitrumWallet": "0x1234567890123456789012345678901234567890",
  "ltvPercentAtIssuance": 80,
  "currentLtvPercent": 82,
  "confirmations": 6,
  "isConfirmed": true,
  "issuanceTxHash": "0x...",
  "createdAt": "2024-01-15T10:30:00.000Z",
  "confirmedAt": "2024-01-15T11:00:00.000Z",
  "repaidAt": null,
  "liquidatedAt": null
}
```

#### 3c. List User's Loans

```bash
curl -X GET "http://localhost:3000/api/loans/user/550e8400-e29b-41d4-a716-446655440000?status=active" \
  -H "Authorization: Bearer $TOKEN"
```

**Expected Response (200):**

```json
{
  "loans": [
    {
      "loanId": "770e8400-e29b-41d4-a716-446655440222",
      "vaultId": "660e8400-e29b-41d4-a716-446655440111",
      "status": "active",
      "loanAmount": "1000000000",
      "collateralValueUsd": 10000,
      "collateralAsset": "BTC",
      "ltvPercentAtIssuance": 80,
      "currentLtvPercent": 82,
      "confirmations": 6,
      "isConfirmed": true,
      "issuanceTxHash": "0x...",
      "createdAt": "2024-01-15T10:30:00.000Z"
    }
  ],
  "total": 1,
  "userId": "550e8400-e29b-41d4-a716-446655440000"
}
```

#### 3d. Release Collateral (After Repayment)

```bash
curl -X POST http://localhost:3000/api/loans/770e8400-e29b-41d4-a716-446655440222/release-collateral \
  -H "Authorization: Bearer $TOKEN"
```

**Expected Response (200, if loan is repaid):**

```json
{
  "status": "pending",
  "message": "PSBT created for collateral release",
  "psbtForUserSigning": "cHNidP8BAP..."
}
```

#### 3e. Get Liquidation Events

```bash
curl -X GET http://localhost:3000/api/loans/770e8400-e29b-41d4-a716-446655440222/liquidations \
  -H "Authorization: Bearer $TOKEN"
```

**Expected Response (200):**

```json
{
  "events": [],
  "total": 0,
  "loanId": "770e8400-e29b-41d4-a716-446655440222"
}
```

---

### Test 4: Admin Operations

#### 4a. Get Platform Configuration

```bash
# First, create an admin token (requires ADMIN_WALLET from env)
export ADMIN_TOKEN="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."

curl -X GET http://localhost:3000/api/admin/config \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

**Expected Response (200):**

```json
{
  "maxLtvPercent": 80,
  "liquidationCheckIntervalMinutes": 5,
  "minConfirmations": 6
}
```

#### 4b. Update Platform Configuration

```bash
curl -X PATCH http://localhost:3000/api/admin/config \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -d '{
    "maxLtvPercent": 75,
    "liquidationCheckIntervalMinutes": 3
  }'
```

**Expected Response (200):**

```json
{
  "maxLtvPercent": 75,
  "liquidationCheckIntervalMinutes": 3,
  "minConfirmations": 6
}
```

#### 4c. Get Platform Statistics

```bash
curl -X GET http://localhost:3000/api/admin/stats \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

**Expected Response (200):**

```json
{
  "totalUsers": 1,
  "totalVaults": 1,
  "totalActiveLoans": 1,
  "totalCollateralValue": 10000,
  "totalIssuedLoans": 1,
  "averageLtvPercent": 82,
  "liquidationEventsLast24h": 0
}
```

#### 4d. Check System Health

```bash
curl -X GET http://localhost:3000/api/admin/health \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

**Expected Response (200):**

```json
{
  "status": "healthy",
  "database": "ok",
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

---

## Error Testing

### Test Invalid Authentication

```bash
curl -X GET http://localhost:3000/api/vaults/$VAULT_ID \
  -H "Authorization: Bearer invalid-token"
```

**Expected Response (401):**

```json
{
  "error": "Invalid token",
  "code": "UNAUTHORIZED",
  "statusCode": 401,
  "details": null,
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

### Test Missing Authorization

```bash
curl -X GET http://localhost:3000/api/vaults/$VAULT_ID
```

**Expected Response (401):**

```json
{
  "error": "Authorization required",
  "code": "UNAUTHORIZED",
  "statusCode": 401,
  "details": null,
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

### Test Invalid Input

```bash
curl -X POST http://localhost:3000/api/vaults \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "publicKeyA": "invalid-key",
    "publicKeyB": "invalid-key",
    "publicKeyC": "invalid-key"
  }'
```

**Expected Response (400):**

```json
{
  "error": "Validation failed",
  "code": "VALIDATION_ERROR",
  "statusCode": 400,
  "details": {
    "publicKeyA": "Does not match pattern",
    "publicKeyB": "Does not match pattern",
    "publicKeyC": "Does not match pattern"
  },
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

### Test Admin-Only Access

```bash
curl -X GET http://localhost:3000/api/admin/stats \
  -H "Authorization: Bearer $TOKEN"
```

**Expected Response (403):**

```json
{
  "error": "Admin access required",
  "code": "ADMIN_REQUIRED",
  "statusCode": 403,
  "details": null,
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

---

## Postman Collection

For easier testing, import this Postman collection template:

```json
{
  "info": {
    "name": "Lenda API Phase 2",
    "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
  },
  "item": [
    {
      "name": "Auth",
      "item": [
        {
          "name": "Login",
          "request": {
            "method": "POST",
            "url": "http://localhost:3000/api/auth/login",
            "body": {
              "mode": "raw",
              "raw": "{\"wallet\":\"0x...\",\"signature\":\"0x...\",\"message\":\"...\",\"timestamp\":1705316400}"
            }
          }
        }
      ]
    },
    {
      "name": "Vaults",
      "item": [
        {
          "name": "Create Vault",
          "request": {
            "method": "POST",
            "url": "http://localhost:3000/api/vaults",
            "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }]
          }
        },
        {
          "name": "Get Vault",
          "request": {
            "method": "GET",
            "url": "http://localhost:3000/api/vaults/{{vaultId}}",
            "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }]
          }
        }
      ]
    }
  ]
}
```

---

## Debugging Tips

### Enable Debug Logging

Set environment variable:

```bash
export LOG_LEVEL=debug
npm run dev
```

This will show:

- Request details (path, method, auth status)
- Service layer operations
- Database queries
- Error stack traces

### Check Request/Response

Use verbose cURL:

```bash
curl -v http://localhost:3000/api/health
```

Or use Postman's built-in request/response inspector.

### Monitor Database

```bash
# Connect to database
psql lenda

# View recent logins
SELECT * FROM user_accounts ORDER BY created_at DESC LIMIT 5;

# View vaults
SELECT id, vault_address, created_at FROM vaults ORDER BY created_at DESC;

# View loans
SELECT id, status, current_ltv_percent FROM loans;

# Monitor connections
SELECT count(*) FROM pg_stat_activity;
```

### Check Service Logs

```bash
# Bitcoin Watcher
grep "BitcoinWatcher" logs/*.log

# Liquidation Engine
grep "LiquidationEngine" logs/*.log

# Repayment Listener
grep "RepaymentListener" logs/*.log
```

---

## Performance Baseline

Expected response times (on local development):

| Endpoint         | Time      |
| ---------------- | --------- |
| POST /auth/login | 50-100ms  |
| POST /vaults     | 100-150ms |
| GET /vaults/:id  | 30-50ms   |
| POST /loans      | 150-200ms |
| GET /loans/:id   | 30-50ms   |
| GET /admin/stats | 100-200ms |

If response times exceed these by 2x, check:

- Database connection pool saturation
- Bitcoin/Arbitrum RPC latency
- CPU/Memory utilization

---

## Next: Frontend Integration

Once API testing is complete, integrate with frontend:

1. **Install HTTP Client**: axios, fetch, or SWR
2. **Base URL**: `http://localhost:3000/api`
3. **Error Handling**: Parse `code` field for client-side logic
4. **Token Storage**: Save in localStorage or secure cookie
5. **Auto-Refresh**: Implement token refresh 1 day before expiry

Example React integration:

```javascript
const api = axios.create({
  baseURL: "http://localhost:3000/api",
});

// Add token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Login
const { token } = await api.post("/auth/login", {
  wallet,
  signature,
  message,
  timestamp,
});
localStorage.setItem("token", token);

// Get vaults
const { vaults } = await api.get("/vaults/user/:userId");
```

---

## Support & Troubleshooting

### Common Issues

**Issue: 401 Unauthorized on all requests**

- **Solution**: Token may be expired. Login again.

**Issue: 403 Admin Required**

- **Solution**: Use admin wallet and generate admin token

**Issue: Database Connection Error**

- **Solution**: Verify PostgreSQL is running: `psql -l`

**Issue: Vault Address Mismatch**

- **Solution**: Verify public keys are in correct compressed format

**Issue: INSUFFICIENT_COLLATERAL on Loan Request**

- **Solution**: Send testnet Bitcoin to vault address first

---

## API Versioning

Current version: **v1** (implicit)

Future versions will use path versioning:

- `/api/v1/vaults`
- `/api/v2/vaults` (backward-incompatible changes)

---

For detailed endpoint documentation, see [API_ENDPOINTS.md](./API_ENDPOINTS.md)
For deployment guide, see [DEPLOYMENT.md](./DEPLOYMENT.md)
