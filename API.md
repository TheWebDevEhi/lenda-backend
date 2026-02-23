# Backend API Reference

## Vault Management

### Create Vault

Creates a new 2-of-3 multisig vault for a user.

```
POST /api/vaults
Content-Type: application/json

{
  "userId": "user-123",
  "publicKeyA": "02a1b2c3d4...",  // User's public key (33 bytes hex)
  "publicKeyB": "02e5f6g7h8...",  // Platform's public key
  "publicKeyC": "02i9j0k1l2..."   // Auditor's public key
}

Response (201 Created):
{
  "vaultId": "vault-456",
  "vaultAddress": "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4",
  "publicKeyA": "02a1b2c3d4...",
  "publicKeyB": "02e5f6g7h8...",
  "publicKeyC": "02i9j0k1l2...",
  "createdAt": "2024-02-23T10:30:00Z"
}
```

### Get Vault

Retrieves vault details.

```
GET /api/vaults/{vaultId}

Response (200 OK):
{
  "vaultId": "vault-456",
  "vaultAddress": "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4",
  "balance": "150000000",  // In satoshis
  "createdAt": "2024-02-23T10:30:00Z"
}
```

## Loan Management

### Issue Loan

Requests a new loan against collateral.

```
POST /api/loans
Content-Type: application/json
Authorization: Bearer {userToken}

{
  "vaultId": "vault-456",
  "loanAmount": "1000000000",  // In wei (USDC has 6 decimals, so 1M wei = 1 USDC)
  "arbitrumWallet": "0x742d35Cc6634C0532925a3b844Bc9e7595f42e48"
}

Response (201 Created):
{
  "loanId": "loan-789",
  "vaultId": "vault-456",
  "status": "active",
  "loanAmount": "1000000000",
  "collateralValueUsd": 50000,
  "ltvPercentAtIssuance": 50,
  "issuanceTxHash": "0xabcd1234...",
  "createdAt": "2024-02-23T10:35:00Z"
}
```

### Get Loan

Retrieves loan information.

```
GET /api/loans/{loanId}

Response (200 OK):
{
  "loanId": "loan-789",
  "vaultId": "vault-456",
  "status": "active",
  "loanAmount": "1000000000",
  "collateralValueUsd": 50000,
  "ltvPercentAtIssuance": 50,
  "currentLtvPercent": 55,
  "confirmations": 12,
  "isConfirmed": true,
  "createdAt": "2024-02-23T10:35:00Z"
}
```

### List User Loans

Lists all loans for a user.

```
GET /api/users/{userId}/loans

Response (200 OK):
{
  "loans": [
    {
      "loanId": "loan-789",
      "status": "active",
      "loanAmount": "1000000000",
      "currentLtvPercent": 55
    }
  ],
  "total": 1
}
```

## Collateral Management

### Get Vault UTXOs

Lists all UTXOs for a vault.

```
GET /api/vaults/{vaultId}/utxos?spent=false

Response (200 OK):
{
  "utxos": [
    {
      "utxoId": "utxo-123",
      "txid": "abc123def456...",
      "vout": 0,
      "amount": "50000000",
      "isSpent": false,
      "brc20": {
        "inscriptionId": "inscription-xyz",
        "tokenTicker": "ORDI",
        "tokenAmount": "1000",
        "tokenDecimals": 8
      }
    }
  ]
}
```

## Repayment

### Initiate Collateral Release

After repayment is detected and confirmed, initiates the PSBT signing flow.

```
POST /api/loans/{loanId}/release-collateral
Content-Type: application/json
Authorization: Bearer {platformToken}

{}

Response (200 OK):
{
  "status": "pending",
  "message": "Collateral release PSBT created",
  "psbtForUserSigning": "cHNidP8BAP...base64..."
}
```

## Liquidation

### Get Liquidation Events

Lists liquidation events for a loan.

```
GET /api/loans/{loanId}/liquidations

Response (200 OK):
{
  "events": [
    {
      "eventId": "liq-event-123",
      "triggeredAt": "2024-02-23T15:00:00Z",
      "triggerLtvPercent": 72,
      "status": "confirmed",
      "liquidationTxid": "bc1..."
    }
  ]
}
```

## Admin Endpoints

### Get Platform Config

```
GET /api/admin/config
Authorization: Bearer {adminToken}

Response (200 OK):
{
  "maxLtvPercent": 70,
  "liquidationCheckIntervalMinutes": 5,
  "minConfirmations": 6
}
```

### Update Platform Config

```
PATCH /api/admin/config
Content-Type: application/json
Authorization: Bearer {adminToken}

{
  "maxLtvPercent": 65
}

Response (200 OK):
{
  "maxLtvPercent": 65,
  "updatedAt": "2024-02-23T16:00:00Z"
}
```

## Error Responses

All endpoints return consistent error responses:

```
{
  "error": "Insufficient collateral value",
  "code": "INSUFFICIENT_COLLATERAL",
  "statusCode": 400,
  "timestamp": "2024-02-23T10:30:00Z"
}
```

### Common Error Codes

- `VAULT_NOT_FOUND` (404): Vault doesn't exist
- `LOAN_NOT_FOUND` (404): Loan doesn't exist
- `INSUFFICIENT_COLLATERAL` (400): Can't borrow this much
- `LTV_EXCEEDED` (400): Loan would exceed LTV limit
- `UNAUTHORIZED` (401): Authentication failed
- `FORBIDDEN` (403): Permission denied
- `INTERNAL_ERROR` (500): Server error

## Authentication

All protected endpoints require JWT tokens in the Authorization header:

```
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

## Rate Limiting

- 100 requests per minute per user
- 1000 requests per minute per admin
