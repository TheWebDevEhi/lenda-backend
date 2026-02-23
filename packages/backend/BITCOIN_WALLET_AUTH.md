# Bitcoin Wallet Authentication via Midl.xyz

This document describes the Bitcoin wallet-based authentication system using Midl.xyz integration.

## Overview

Instead of traditional username/password or Ethereum wallet authentication, Lenda uses **Bitcoin wallet message signing** for user authentication. This provides:

- ✅ **Self-sovereign identity** - No password storage
- ✅ **Bitcoin native** - Works with all Bitcoin wallets (Unisat, Xverse, Leather, etc.)
- ✅ **Midl.xyz integration** - Bitcoin blockchain interaction
- ✅ **Replay attack protection** - 5-minute timestamp window
- ✅ **No private key exposure** - Only public key and signature needed

## Authentication Flow

```
┌─────────────────────────────────────────────────────────────────┐
│ 1. User initiates login                                          │
│    - Wallet address: bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4 │
└─────────────────────┬───────────────────────────────────────────┘
                      ↓
┌─────────────────────────────────────────────────────────────────┐
│ 2. Generate login message                                        │
│    Message: "Login to Lenda"                                     │
│    Timestamp: current Unix time                                  │
└─────────────────────┬───────────────────────────────────────────┘
                      ↓
┌─────────────────────────────────────────────────────────────────┐
│ 3. User signs message with Bitcoin wallet                        │
│    - Wallet extension signs message with private key             │
│    - Returns signature (never exposes private key)               │
└─────────────────────┬───────────────────────────────────────────┘
                      ↓
┌─────────────────────────────────────────────────────────────────┐
│ 4. Send to Lenda API                                             │
│    POST /api/auth/login                                          │
│    {                                                              │
│      "bitcoinAddress": "bc1qw...",                               │
│      "signature": "3044...",                                     │
│      "message": "Login to Lenda",                                │
│      "timestamp": 1708647600,                                    │
│      "publicKey": "0279be..."                                    │
│    }                                                              │
└─────────────────────┬───────────────────────────────────────────┘
                      ↓
┌─────────────────────────────────────────────────────────────────┐
│ 5. Lenda API verifies                                            │
│    - Check timestamp (< 5 minutes old)                           │
│    - Verify signature via Midl.xyz                               │
│    - Match address to public key                                 │
└─────────────────────┬───────────────────────────────────────────┘
                      ↓
┌─────────────────────────────────────────────────────────────────┐
│ 6. Create/retrieve user account                                  │
│    - Check if user exists by Bitcoin address                    │
│    - Create new user if first login                              │
│    - Issue JWT token for session                                 │
└─────────────────────┬───────────────────────────────────────────┘
                      ↓
┌─────────────────────────────────────────────────────────────────┐
│ 7. Return JWT token                                              │
│    {                                                              │
│      "token": "eyJhbGci...",                                     │
│      "userId": "user-123",                                       │
│      "wallet": "bc1qw...",                                       │
│      "expiresIn": 86400                                          │
│    }                                                              │
└─────────────────────────────────────────────────────────────────┘
```

## API Endpoints

### POST /api/auth/login

**Authenticate user with Bitcoin wallet signature**

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "bitcoinAddress": "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4",
    "signature": "3044022001234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef02201234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
    "message": "Login to Lenda",
    "timestamp": 1708647600,
    "publicKey": "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798"
  }'
```

**Request Body**:

```typescript
{
  bitcoinAddress: string; // Valid Bitcoin address (P2PKH, P2SH, P2WPKH)
  signature: string; // Message signature (80-200 hex chars)
  message: string; // Message that was signed
  timestamp: number; // Unix timestamp of signature (< 5 min old)
  publicKey: string; // Bitcoin public key (compressed or uncompressed)
}
```

**Response (200)**:

```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "userId": "user-123",
  "wallet": "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4",
  "expiresIn": 86400
}
```

**Error Responses**:

- **400 Bad Request** - Invalid Bitcoin address or signature format

  ```json
  {
    "error": "Invalid Bitcoin address format"
  }
  ```

- **401 Unauthorized** - Signature verification failed

  ```json
  {
    "error": "Invalid credentials"
  }
  ```

- **400 Bad Request** - Signature expired (> 5 mins old)
  ```json
  {
    "error": "Signature expired"
  }
  ```

## Bitcoin Address Formats Supported

### P2PKH (Pay-to-Public-Key-Hash) - Legacy

- **Pattern**: `1[a-zA-Z0-9]{33}`
- **Example**: `1A1z7agoat8Bt5sCvUULntQcN8CNZv615`
- **Supported by**: All Bitcoin wallets

### P2SH (Pay-to-Script-Hash)

- **Pattern**: `3[a-zA-Z0-9]{33}`
- **Example**: `3J98t1WpEZ73CNmYviecrnyiWrnqRhWNLy`
- **Supported by**: Most wallets

### P2WPKH (Pay-to-Witness-Public-Key-Hash) - Native SegWit

- **Pattern**: `bc1[a-z0-9]{39}`
- **Example**: `bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4`
- **Recommended**: Most efficient and recommended

### Testnet Addresses

- **P2PKH**: `m` or `n` prefix (e.g., `mipcBbFg9gMiCh81Kj8tqqdgoZub1ZJRfn`)
- **P2WPKH**: `tb1` prefix

## Supported Bitcoin Wallets

✅ **Hardware Wallets**:

- Ledger Live (Bitcoin App)
- Trezor Suite
- Coldcard

✅ **Software Wallets**:

- Unisat (Recommended for inscription/NFT users)
- Xverse (Best for Stacks/Bitcoin L2)
- Leather (Stacks/Bitcoin dApps)
- MetaMask (with Bitcoin support)
- Sparrow Wallet

✅ **Mobile Wallets**:

- Blue Wallet
- Muun Wallet
- Casa

## Public Key Formats

### Compressed Public Key (33 bytes = 66 hex chars)

Recommended for space efficiency.

```
02 + 64 hex characters
Example: 0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798
```

**Structure**:

- Starts with `02` or `03` (prefix byte)
- Contains compressed x-coordinate only

### Uncompressed Public Key (65 bytes = 130 hex chars)

Full format, supported by all wallets.

```
04 + 128 hex characters
Example: 0479be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8
```

**Structure**:

- Starts with `04` (prefix byte)
- Contains full x and y coordinates

## Signature Format

Bitcoin message signatures are DER-encoded (Distinguished Encoding Rules):

```
3044                        // DER sequence header
  0220 + 64 hex chars       // r value
  0220 + 64 hex chars       // s value
```

**Example**:

```
3044022001234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef02201234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef
```

## Security Features

### 1. Timestamp Validation

- Signatures must be <= 5 minutes old
- Prevents replay attacks (using old signatures)
- Verified on server side

### 2. Signature Verification

- Verified via Midl.xyz API
- Matches signature to Bitcoin address
- Ensures user controls the wallet address

### 3. No Private Key Exposure

- Only public key and signature transmitted
- Private key never leaves wallet
- Wallet extension handles signing

### 4. Message Format

- User always sees what they're signing
- Message is human-readable
- Cannot be exploited for other transactions

## Implementation Examples

### JavaScript/TypeScript Frontend

```typescript
// 1. Connect to Bitcoin wallet
const accounts = await window.unisat.getAccounts();
const bitcoinAddress = accounts[0];

// 2. Get public key
const pubkey = await window.unisat.getPublicKey();

// 3. Create login message
const message = "Login to Lenda";
const timestamp = Math.floor(Date.now() / 1000);

// 4. Sign message
const signature = await window.unisat.signMessage(message);

// 5. Send to Lenda API
const response = await fetch("http://localhost:3000/api/auth/login", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    bitcoinAddress,
    signature,
    message,
    timestamp,
    publicKey: pubkey,
  }),
});

const { token, userId } = await response.json();

// 6. Store token and use for authenticated requests
localStorage.setItem("jwtToken", token);
```

### CURL Example

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "bitcoinAddress": "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4",
    "signature": "3044022001234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef02201234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
    "message": "Login to Lenda",
    "timestamp": 1708647600,
    "publicKey": "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798"
  }'
```

## Midl.xyz Integration

Lenda uses **Midl.xyz** for Bitcoin blockchain interactions:

- **RPC Endpoint**: `https://testnet-rpc.midl.xyz` (testnet) or mainnet equivalent
- **Authentication**: API key in header
- **Signature Verification**: Via Midl.xyz `/bitcoin/verifyMessage` endpoint
- **UTXO Queries**: Track collateral and repayments
- **Transaction Broadcasting**: Submit signed transactions

### Midl.xyz API Calls

**Verify Signature**:

```bash
POST https://testnet-rpc.midl.xyz/bitcoin/verifyMessage
Authorization: Bearer YOUR_API_KEY
Content-Type: application/json

{
  "address": "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4",
  "message": "Login to Lenda",
  "signature": "3044..."
}
```

**Get Balance**:

```bash
POST https://testnet-rpc.midl.xyz/bitcoin/getBalance
Authorization: Bearer YOUR_API_KEY
Content-Type: application/json

{
  "address": "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4"
}
```

**Get UTXOs**:

```bash
POST https://testnet-rpc.midl.xyz/bitcoin/getUTXOs
Authorization: Bearer YOUR_API_KEY
Content-Type: application/json

{
  "address": "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4",
  "minConfirmations": 0
}
```

## Environment Configuration

```bash
# .env file
MIDL_RPC_URL=https://testnet-rpc.midl.xyz
MIDL_API_KEY=your_midl_api_key_here
JWT_SECRET=your_jwt_secret_here
```

## Testing

Unit tests are located in:

- `tests/api/bitcoin-wallet-auth.test.ts` - Authentication tests
- `tests/services/midl-integration.test.ts` - Midl.xyz integration tests

Run tests:

```bash
npm test -- --testNamePattern="Bitcoin Wallet"
```

## Troubleshooting

### "Invalid Bitcoin address format"

- Check address starts with `1`, `3`, or `bc1`
- Verify address length (25-62 chars depending on type)
- Use Bitcoin address validator online

### "Signature expired"

- Ensure clock is synchronized (NTP)
- Create new login request with fresh timestamp
- Check 5-minute window hasn't expired

### "Invalid signature"

- Verify correct message was signed
- Check public key matches address
- Ensure signature is valid DER format

### "User not found after signature verification"

- First login creates new user account automatically
- Reload page if account just created
- Check database connection

## Security Best Practices

1. **Always use HTTPS** in production
2. **Validate timestamp** on server (< 5 minutes)
3. **Verify signature** against address
4. **Use strong JWT secret** for token generation
5. **Implement rate limiting** on login endpoint
6. **Log failed attempts** for security monitoring
7. **Never log private keys** or signatures
8. **Rotate API keys** regularly

---

**Last Updated**: February 23, 2026  
**Status**: Production Ready  
**Midl.xyz Integration**: Complete
