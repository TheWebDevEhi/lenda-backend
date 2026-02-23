# API Endpoints Reference

Complete documentation of all REST API endpoints for the Lenda lending platform.

## Base URL

```
http://localhost:3000/api
```

## Authentication

All protected endpoints require a Bearer token in the Authorization header:

```
Authorization: Bearer <JWT_TOKEN>
```

Token is obtained via the `/auth/login` endpoint.

## Response Format

All responses follow a standard format:

### Success Response (200, 201)

```json
{
  "data": {
    /* endpoint-specific data */
  },
  "timestamp": "2024-01-15T10:30:00Z"
}
```

### Error Response (4xx, 5xx)

```json
{
  "error": "Error message",
  "code": "ERROR_CODE",
  "statusCode": 400,
  "details": {
    /* optional additional info */
  },
  "timestamp": "2024-01-15T10:30:00Z"
}
```

---

## Authentication Endpoints

### POST /auth/login

Authenticate a user with wallet signature.

**Request:**

```json
{
  "wallet": "0x1234567890123456789012345678901234567890",
  "signature": "0x...",
  "message": "Sign this message to prove ownership",
  "timestamp": 1705316400
}
```

**Response (200):**

```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "userId": "550e8400-e29b-41d4-a716-446655440000",
  "expiresIn": 2592000
}
```

**Errors:**

- `400 INVALID_CREDENTIALS` - Signature verification failed
- `400 INVALID_REQUEST` - Signature expired (> 5 minutes old)

---

### POST /auth/verify

Verify that a JWT token is valid.

**Request (Authenticated):**

```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**Response (200):**

```json
{
  "valid": true,
  "message": "Token is valid"
}
```

---

## Vault Endpoints

### POST /vaults

Create a new 2-of-3 multisig vault.

**Request (Authenticated):**

```json
{
  "publicKeyA": "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798",
  "publicKeyB": "02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7d91d92e47816a7b8",
  "publicKeyC": "02f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9"
}
```

**Response (201):**

```json
{
  "vaultId": "550e8400-e29b-41d4-a716-446655440000",
  "vaultAddress": "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4",
  "publicKeyA": "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798",
  "publicKeyB": "02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7d91d92e47816a7b8",
  "publicKeyC": "02f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9",
  "createdAt": "2024-01-15T10:30:00Z"
}
```

**Errors:**

- `400 VALIDATION_ERROR` - Invalid public key format

---

### GET /vaults/:vaultId

Get detailed vault information including balance.

**Response (200):**

```json
{
  "vaultId": "550e8400-e29b-41d4-a716-446655440000",
  "vaultAddress": "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4",
  "balance": "2500000",
  "publicKeyA": "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798",
  "publicKeyB": "02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7d91d92e47816a7b8",
  "publicKeyC": "02f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9",
  "createdAt": "2024-01-15T10:30:00Z"
}
```

**Errors:**

- `404 VAULT_NOT_FOUND` - Vault doesn't exist
- `403 FORBIDDEN` - User doesn't own this vault

---

### GET /vaults/:vaultId/utxos

List all UTXOs in a vault.

**Query Parameters:**

- `spent` (optional): Filter by spent status (`true` or `false`)

**Response (200):**

```json
{
  "utxos": [
    {
      "utxoId": "550e8400-e29b-41d4-a716-446655440000",
      "txid": "0000000000000000000000000000000000000000000000000000000000000000",
      "vout": 0,
      "amount": "1000000",
      "isSpent": false,
      "brc20": {
        "inscriptionId": "550e8400e29b41d4a716446655440000i0",
        "tokenTicker": "ORDI",
        "tokenAmount": "1000",
        "tokenDecimals": 0
      }
    }
  ],
  "total": 1,
  "vaultAddress": "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4"
}
```

**Errors:**

- `404 VAULT_NOT_FOUND` - Vault doesn't exist
- `403 FORBIDDEN` - User doesn't own this vault

---

### GET /vaults/user/:userId

List all vaults owned by a user.

**Response (200):**

```json
{
  "vaults": [
    {
      "vaultId": "550e8400-e29b-41d4-a716-446655440000",
      "vaultAddress": "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4",
      "publicKeyA": "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798",
      "publicKeyB": "02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7d91d92e47816a7b8",
      "publicKeyC": "02f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9",
      "createdAt": "2024-01-15T10:30:00Z"
    }
  ],
  "total": 1
}
```

**Errors:**

- `403 FORBIDDEN` - User can only view their own vaults

---

## Loan Endpoints

### POST /loans

Request a loan against collateral in a vault.

**Request (Authenticated):**

```json
{
  "vaultId": "550e8400-e29b-41d4-a716-446655440000",
  "loanAmount": "1000000000",
  "arbitrumWallet": "0x1234567890123456789012345678901234567890"
}
```

**Response (201):**

```json
{
  "loanId": "660e8400-e29b-41d4-a716-446655440111",
  "vaultId": "550e8400-e29b-41d4-a716-446655440000",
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

**Errors:**

- `404 VAULT_NOT_FOUND` - Vault doesn't exist
- `403 FORBIDDEN` - User doesn't own vault
- `409 INSUFFICIENT_COLLATERAL` - Not enough collateral for loan
- `409 LTV_EXCEEDED` - Requested amount exceeds LTV limit

---

### GET /loans/:loanId

Get detailed loan information.

**Response (200):**

```json
{
  "loanId": "660e8400-e29b-41d4-a716-446655440111",
  "vaultId": "550e8400-e29b-41d4-a716-446655440000",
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
  "createdAt": "2024-01-15T10:30:00Z",
  "confirmedAt": "2024-01-15T11:00:00Z",
  "repaidAt": null,
  "liquidatedAt": null
}
```

**Errors:**

- `404 LOAN_NOT_FOUND` - Loan doesn't exist
- `403 FORBIDDEN` - User doesn't own this loan

---

### GET /loans/user/:userId

List all loans for a user.

**Query Parameters:**

- `status` (optional): Filter by status (`active`, `repaid`, `liquidated`, `defaulted`)

**Response (200):**

```json
{
  "loans": [
    {
      "loanId": "660e8400-e29b-41d4-a716-446655440111",
      "vaultId": "550e8400-e29b-41d4-a716-446655440000",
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
  "userId": "550e8400-e29b-41d4-a716-446655440000"
}
```

**Errors:**

- `403 FORBIDDEN` - User can only view their own loans

---

### POST /loans/:loanId/release-collateral

Initiate collateral release after loan repayment.

**Response (200):**

```json
{
  "status": "pending",
  "message": "PSBT created for collateral release",
  "psbtForUserSigning": "cHNidP8BAP..."
}
```

**Errors:**

- `404 LOAN_NOT_FOUND` - Loan doesn't exist
- `403 FORBIDDEN` - User doesn't own this loan
- `409 INVALID_REQUEST` - Loan must be in repaid status

---

### GET /loans/:loanId/liquidations

Get liquidation history for a loan.

**Response (200):**

```json
{
  "events": [
    {
      "eventId": "770e8400-e29b-41d4-a716-446655440222",
      "loanId": "660e8400-e29b-41d4-a716-446655440111",
      "status": "pending_audit",
      "triggerLtvPercent": 85,
      "liquidationTxHash": "0x...",
      "createdAt": "2024-01-15T12:00:00Z"
    }
  ],
  "total": 1,
  "loanId": "660e8400-e29b-41d4-a716-446655440111"
}
```

**Errors:**

- `404 LOAN_NOT_FOUND` - Loan doesn't exist
- `403 FORBIDDEN` - User doesn't own this loan

---

## Admin Endpoints

All admin endpoints require admin authentication token.

### GET /admin/config

Get current platform configuration.

**Response (200):**

```json
{
  "maxLtvPercent": 80,
  "liquidationCheckIntervalMinutes": 5,
  "minConfirmations": 6
}
```

**Errors:**

- `403 ADMIN_REQUIRED` - User doesn't have admin privileges

---

### PATCH /admin/config

Update platform configuration.

**Request (Admin Required):**

```json
{
  "maxLtvPercent": 75,
  "liquidationCheckIntervalMinutes": 3
}
```

**Response (200):**

```json
{
  "maxLtvPercent": 75,
  "liquidationCheckIntervalMinutes": 3,
  "minConfirmations": 6
}
```

**Errors:**

- `403 ADMIN_REQUIRED` - User doesn't have admin privileges
- `400 VALIDATION_ERROR` - Invalid parameter values

---

### GET /admin/stats

Get platform statistics.

**Response (200):**

```json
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

**Errors:**

- `403 ADMIN_REQUIRED` - User doesn't have admin privileges

---

### GET /admin/health

Check platform health status.

**Response (200):**

```json
{
  "status": "healthy",
  "database": "ok",
  "timestamp": "2024-01-15T10:30:00Z"
}
```

**Errors:**

- `503 SERVICE_UNAVAILABLE` - System unhealthy

---

## Error Codes Reference

| Code                    | HTTP | Meaning                   |
| ----------------------- | ---- | ------------------------- |
| VALIDATION_ERROR        | 400  | Request validation failed |
| INVALID_REQUEST         | 400  | Invalid request format    |
| INVALID_CREDENTIALS     | 401  | Login credentials invalid |
| UNAUTHORIZED            | 401  | Missing or invalid token  |
| FORBIDDEN               | 403  | Insufficient permissions  |
| ADMIN_REQUIRED          | 403  | Admin privileges required |
| NOT_FOUND               | 404  | Resource not found        |
| VAULT_NOT_FOUND         | 404  | Vault not found           |
| LOAN_NOT_FOUND          | 404  | Loan not found            |
| USER_NOT_FOUND          | 404  | User not found            |
| VAULT_EXISTS            | 409  | Vault already exists      |
| INSUFFICIENT_COLLATERAL | 409  | Not enough collateral     |
| LTV_EXCEEDED            | 409  | LTV limit exceeded        |
| INSUFFICIENT_BALANCE    | 409  | Insufficient balance      |
| INTERNAL_ERROR          | 500  | Server error              |
| DATABASE_ERROR          | 500  | Database error            |
| RPC_ERROR               | 500  | RPC call failed           |

---

## Common Patterns

### Pagination (for future list endpoints)

**Query Parameters:**

```
?skip=0&limit=10&sort=createdAt:desc
```

**Response:**

```json
{
  "data": [
    /* items */
  ],
  "total": 100,
  "skip": 0,
  "limit": 10
}
```

---

## Testing

### Example cURL Commands

**Login:**

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "wallet": "0x1234567890123456789012345678901234567890",
    "signature": "0x...",
    "message": "Sign message",
    "timestamp": 1705316400
  }'
```

**Create Vault:**

```bash
curl -X POST http://localhost:3000/api/vaults \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "publicKeyA": "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798",
    "publicKeyB": "02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7d91d92e47816a7b8",
    "publicKeyC": "02f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9"
  }'
```

**Get Vault Details:**

```bash
curl -X GET http://localhost:3000/api/vaults/550e8400-e29b-41d4-a716-446655440000 \
  -H "Authorization: Bearer YOUR_TOKEN"
```

---

## Rate Limiting

Rate limiting is not yet implemented but planned for production.

## CORS

CORS is configured for development. Production deployment requires proper CORS headers configuration.
