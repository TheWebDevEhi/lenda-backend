# API Quick Reference Card

A quick lookup guide for the Lenda REST API Phase 2 endpoints.

## Base URL

```
http://localhost:3000/api
```

## Authentication Header

```
Authorization: Bearer <JWT_TOKEN>
```

---

## Authentication Endpoints

### Login

```
POST /auth/login
Content-Type: application/json

{
  "wallet": "0x...",
  "signature": "0x...",
  "message": "Sign this message",
  "timestamp": 1705316400
}

Response: 200
{
  "token": "eyJ...",
  "userId": "550e8400-...",
  "expiresIn": 2592000
}
```

### Verify Token

```
POST /auth/verify
Authorization: Bearer <TOKEN>

{
  "token": "<JWT_TOKEN>"
}

Response: 200
{
  "valid": true,
  "message": "Token is valid"
}
```

---

## Vault Endpoints

### Create Vault

```
POST /vaults
Authorization: Bearer <TOKEN>

{
  "publicKeyA": "0279be...",
  "publicKeyB": "02c604...",
  "publicKeyC": "02f930..."
}

Response: 201
{
  "vaultId": "660e8400-...",
  "vaultAddress": "bc1q...",
  "publicKeyA": "0279be...",
  "publicKeyB": "02c604...",
  "publicKeyC": "02f930...",
  "createdAt": "2024-01-15T10:30:00Z"
}
```

### Get Vault

```
GET /vaults/:vaultId
Authorization: Bearer <TOKEN>

Response: 200
{
  "vaultId": "660e8400-...",
  "vaultAddress": "bc1q...",
  "balance": "2500000",
  "publicKeyA": "0279be...",
  "publicKeyB": "02c604...",
  "publicKeyC": "02f930...",
  "createdAt": "2024-01-15T10:30:00Z"
}
```

### List Vault UTXOs

```
GET /vaults/:vaultId/utxos?spent=false
Authorization: Bearer <TOKEN>

Query Parameters:
  - spent (optional): "true" or "false"

Response: 200
{
  "utxos": [
    {
      "utxoId": "550e8400-...",
      "txid": "000000...",
      "vout": 0,
      "amount": "1000000",
      "isSpent": false,
      "brc20": {
        "inscriptionId": "550e8400...",
        "tokenTicker": "ORDI",
        "tokenAmount": "1000",
        "tokenDecimals": 0
      }
    }
  ],
  "total": 1,
  "vaultAddress": "bc1q..."
}
```

### List User Vaults

```
GET /vaults/user/:userId
Authorization: Bearer <TOKEN>

Response: 200
{
  "vaults": [
    {
      "vaultId": "660e8400-...",
      "vaultAddress": "bc1q...",
      "publicKeyA": "0279be...",
      "publicKeyB": "02c604...",
      "publicKeyC": "02f930...",
      "createdAt": "2024-01-15T10:30:00Z"
    }
  ],
  "total": 1
}
```

---

## Loan Endpoints

### Create Loan

```
POST /loans
Authorization: Bearer <TOKEN>

{
  "vaultId": "660e8400-...",
  "loanAmount": "1000000000",
  "arbitrumWallet": "0x1234..."
}

Response: 201
{
  "loanId": "770e8400-...",
  "vaultId": "660e8400-...",
  "status": "active",
  "loanAmount": "1000000000",
  "collateralValueUsd": 10000,
  "collateralAsset": "BTC",
  "ltvPercentAtIssuance": 80,
  "currentLtvPercent": 80,
  "confirmations": 0,
  "isConfirmed": false,
  "issuanceTxHash": "0x...",
  "createdAt": "2024-01-15T10:30:00Z"
}
```

### Get Loan

```
GET /loans/:loanId
Authorization: Bearer <TOKEN>

Response: 200
{
  "loanId": "770e8400-...",
  "vaultId": "660e8400-...",
  "status": "active",
  "loanAmount": "1000000000",
  "collateralValueUsd": 10000,
  "collateralAsset": "BTC",
  "collateralUtxo": "550e8400-...",
  "collateralAmount": "250000000",
  "arbitrumWallet": "0x1234...",
  "ltvPercentAtIssuance": 80,
  "currentLtvPercent": 82,
  "confirmations": 6,
  "isConfirmed": true,
  "issuanceTxHash": "0x...",
  "createdAt": "2024-01-15T10:30:00Z",
  "confirmedAt": "2024-01-15T11:00:00Z",
  "repaidAt": null,
  "liquidatedAt": null
}
```

### List User Loans

```
GET /loans/user/:userId?status=active
Authorization: Bearer <TOKEN>

Query Parameters:
  - status (optional): "active", "repaid", "liquidated", "defaulted"

Response: 200
{
  "loans": [
    {
      "loanId": "770e8400-...",
      "vaultId": "660e8400-...",
      "status": "active",
      "loanAmount": "1000000000",
      "collateralValueUsd": 10000,
      "collateralAsset": "BTC",
      "ltvPercentAtIssuance": 80,
      "currentLtvPercent": 82,
      "confirmations": 6,
      "isConfirmed": true,
      "issuanceTxHash": "0x...",
      "createdAt": "2024-01-15T10:30:00Z"
    }
  ],
  "total": 1,
  "userId": "550e8400-..."
}
```

### Release Collateral

```
POST /loans/:loanId/release-collateral
Authorization: Bearer <TOKEN>

Response: 200
{
  "status": "pending",
  "message": "PSBT created for collateral release",
  "psbtForUserSigning": "cHNidP8BAP..."
}
```

### Get Liquidations

```
GET /loans/:loanId/liquidations
Authorization: Bearer <TOKEN>

Response: 200
{
  "events": [
    {
      "eventId": "770e8400-...",
      "loanId": "660e8400-...",
      "status": "pending_audit",
      "triggerLtvPercent": 85,
      "liquidationTxHash": "0x...",
      "createdAt": "2024-01-15T12:00:00Z"
    }
  ],
  "total": 1,
  "loanId": "660e8400-..."
}
```

---

## Admin Endpoints

### Get Config

```
GET /admin/config
Authorization: Bearer <ADMIN_TOKEN>

Response: 200
{
  "maxLtvPercent": 80,
  "liquidationCheckIntervalMinutes": 5,
  "minConfirmations": 6
}
```

### Update Config

```
PATCH /admin/config
Authorization: Bearer <ADMIN_TOKEN>

{
  "maxLtvPercent": 75,
  "liquidationCheckIntervalMinutes": 3
}

Response: 200
{
  "maxLtvPercent": 75,
  "liquidationCheckIntervalMinutes": 3,
  "minConfirmations": 6
}
```

### Get Stats

```
GET /admin/stats
Authorization: Bearer <ADMIN_TOKEN>

Response: 200
{
  "totalUsers": 42,
  "totalVaults": 68,
  "totalActiveLoans": 15,
  "totalCollateralValue": 5000000,
  "totalIssuedLoans": 23,
  "averageLtvPercent": 72.5,
  "liquidationEventsLast24h": 2
}
```

### Health Check

```
GET /admin/health
Authorization: Bearer <ADMIN_TOKEN>

Response: 200
{
  "status": "healthy",
  "database": "ok",
  "timestamp": "2024-01-15T10:30:00Z"
}
```

---

## Error Codes

| Code                    | Status | Meaning                   |
| ----------------------- | ------ | ------------------------- |
| VALIDATION_ERROR        | 400    | Request validation failed |
| INVALID_REQUEST         | 400    | Invalid request format    |
| INVALID_CREDENTIALS     | 401    | Login failed              |
| UNAUTHORIZED            | 401    | Missing/invalid token     |
| FORBIDDEN               | 403    | Insufficient permissions  |
| ADMIN_REQUIRED          | 403    | Admin privileges required |
| NOT_FOUND               | 404    | Resource not found        |
| VAULT_NOT_FOUND         | 404    | Vault doesn't exist       |
| LOAN_NOT_FOUND          | 404    | Loan doesn't exist        |
| USER_NOT_FOUND          | 404    | User doesn't exist        |
| VAULT_EXISTS            | 409    | Vault already exists      |
| INSUFFICIENT_COLLATERAL | 409    | Not enough collateral     |
| LTV_EXCEEDED            | 409    | LTV limit exceeded        |
| INSUFFICIENT_BALANCE    | 409    | Insufficient balance      |
| INTERNAL_ERROR          | 500    | Server error              |
| DATABASE_ERROR          | 500    | Database error            |
| RPC_ERROR               | 500    | RPC call failed           |

---

## Validation Patterns

### Bitcoin Address

- Format: bc1 (segwit), 1 (legacy), 3 (multisig)
- Example: `bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4`

### Ethereum Address

- Format: 0x + 40 hex characters
- Example: `0x1234567890123456789012345678901234567890`

### Bitcoin Public Key

- Format: 66 hex characters (compressed)
- Example: `0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798`

### UUID

- Format: Standard RFC 4122
- Example: `550e8400-e29b-41d4-a716-446655440000`

### TXID

- Format: 64 hex characters
- Example: `0000000000000000000000000000000000000000000000000000000000000000`

---

## Example cURL Commands

### Login

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "wallet": "0x...",
    "signature": "0x...",
    "message": "Sign message",
    "timestamp": 1705316400
  }'
```

### Create Vault

```bash
TOKEN="eyJ..."

curl -X POST http://localhost:3000/api/vaults \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "publicKeyA": "0279be...",
    "publicKeyB": "02c604...",
    "publicKeyC": "02f930..."
  }'
```

### Get Vault

```bash
TOKEN="eyJ..."
VAULT_ID="660e8400-..."

curl -X GET http://localhost:3000/api/vaults/$VAULT_ID \
  -H "Authorization: Bearer $TOKEN"
```

### List Vaults

```bash
TOKEN="eyJ..."
USER_ID="550e8400-..."

curl -X GET http://localhost:3000/api/vaults/user/$USER_ID \
  -H "Authorization: Bearer $TOKEN"
```

### Create Loan

```bash
TOKEN="eyJ..."

curl -X POST http://localhost:3000/api/loans \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "vaultId": "660e8400-...",
    "loanAmount": "1000000000",
    "arbitrumWallet": "0x1234..."
  }'
```

### List Loans

```bash
TOKEN="eyJ..."
USER_ID="550e8400-..."

curl -X GET "http://localhost:3000/api/loans/user/$USER_ID?status=active" \
  -H "Authorization: Bearer $TOKEN"
```

### Get Admin Stats

```bash
ADMIN_TOKEN="eyJ..."

curl -X GET http://localhost:3000/api/admin/stats \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

---

## Response Format

All successful responses have this format:

```json
{
  "fieldA": "value",
  "fieldB": 123,
  "fieldC": [...]
}
```

All error responses have this format:

```json
{
  "error": "Error message",
  "code": "ERROR_CODE",
  "statusCode": 400,
  "details": {
    "field": "specific error"
  },
  "timestamp": "2024-01-15T10:30:00Z"
}
```

---

## Common Status Codes

- **200** - Success
- **201** - Created (resources)
- **400** - Bad request (validation error)
- **401** - Unauthorized (missing/invalid token)
- **403** - Forbidden (insufficient permissions)
- **404** - Not found (resource doesn't exist)
- **409** - Conflict (constraint violation)
- **500** - Server error

---

## Quick Setup

```bash
# 1. Start the server
npm run dev

# 2. Login
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"wallet":"0x...","signature":"0x...","message":"...","timestamp":'$(date +%s)'}'

# 3. Save token
TOKEN="<token from response>"

# 4. Create vault
curl -X POST http://localhost:3000/api/vaults \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"publicKeyA":"...","publicKeyB":"...","publicKeyC":"..."}'

# 5. View documentation
open http://localhost:3000/docs
```

---

## Links

- **Full API Docs**: [API_ENDPOINTS.md](./API_ENDPOINTS.md)
- **Testing Guide**: [TESTING_GUIDE.md](./TESTING_GUIDE.md)
- **Phase 2 Details**: [PHASE_2_COMPLETE.md](./PHASE_2_COMPLETE.md)
- **Implementation Summary**: [IMPLEMENTATION_SUMMARY.md](./IMPLEMENTATION_SUMMARY.md)

---

**Version**: 1.0
**Last Updated**: January 15, 2024
**Status**: ✅ Complete and Ready for Testing
