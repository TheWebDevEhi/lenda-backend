# Phase 4 API Documentation - Week 1-2 Features

## Table of Contents

1. [MFA Endpoints](#mfa-endpoints)
2. [Password Endpoints](#password-endpoints)
3. [API Versioning](#api-versioning)
4. [Redis Integration](#redis-integration)

---

## MFA Endpoints

### POST /api/mfa/enroll

**Start MFA enrollment process**

```bash
curl -X POST http://localhost:3000/api/mfa/enroll \
  -H "Authorization: Bearer YOUR-JWT-TOKEN" \
  -H "Content-Type: application/json"
```

**Response (200)**:

```json
{
  "success": true,
  "data": {
    "secret": "JBSWY3DPEBLW64TMMQ======",
    "qrCode": "data:image/png;base64,...",
    "message": "Scan the QR code with your authenticator app"
  }
}
```

### POST /api/mfa/verify-enrollment

**Verify MFA enrollment with 6-digit code**

```bash
curl -X POST http://localhost:3000/api/mfa/verify-enrollment \
  -H "Authorization: Bearer YOUR-JWT-TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"code": "123456"}'
```

**Response (200)**:

```json
{
  "success": true,
  "data": {
    "message": "MFA enabled successfully",
    "backupCodes": ["BACKUP123", "BACKUP456", ...],
    "warning": "Save these backup codes in a safe place"
  }
}
```

### POST /api/mfa/verify

**Verify TOTP code during login**

```bash
curl -X POST http://localhost:3000/api/mfa/verify \
  -H "Content-Type: application/json" \
  -d '{"userId": "user-123", "code": "123456"}'
```

**Response (200)**:

```json
{
  "success": true,
  "data": {
    "message": "MFA verification successful",
    "verified": true
  }
}
```

### POST /api/mfa/verify-backup

**Use backup code as fallback**

```bash
curl -X POST http://localhost:3000/api/mfa/verify-backup \
  -H "Content-Type: application/json" \
  -d '{"userId": "user-123", "code": "BACKUP123456"}'
```

**Response (200)**:

```json
{
  "success": true,
  "data": {
    "message": "Backup code verified",
    "verified": true,
    "remainingCodes": 9
  }
}
```

### GET /api/mfa/status

**Check MFA status for current user**

```bash
curl -X GET http://localhost:3000/api/mfa/status \
  -H "Authorization: Bearer YOUR-JWT-TOKEN"
```

**Response (200)**:

```json
{
  "success": true,
  "data": {
    "mfaEnabled": true,
    "enabledAt": 1703017200000,
    "backupCodesRemaining": 9
  }
}
```

### POST /api/mfa/disable

**Disable MFA for user**

```bash
curl -X POST http://localhost:3000/api/mfa/disable \
  -H "Authorization: Bearer YOUR-JWT-TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"password": "SecurePassword@123"}'
```

**Response (200)**:

```json
{
  "success": true,
  "data": {
    "message": "MFA has been disabled"
  }
}
```

### POST /api/mfa/regenerate-backup

**Generate new backup codes**

```bash
curl -X POST http://localhost:3000/api/mfa/regenerate-backup \
  -H "Authorization: Bearer YOUR-JWT-TOKEN"
```

**Response (200)**:

```json
{
  "success": true,
  "data": {
    "backupCodes": ["BACKUP123", ...],
    "message": "Backup codes regenerated successfully"
  }
}
```

---

## Password Endpoints

### POST /api/password/change

**Change current password**

```bash
curl -X POST http://localhost:3000/api/password/change \
  -H "Authorization: Bearer YOUR-JWT-TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "currentPassword": "OldPassword@123",
    "newPassword": "NewPassword@456",
    "confirmPassword": "NewPassword@456"
  }'
```

**Response (200)**:

```json
{
  "success": true,
  "data": {
    "message": "Password changed successfully"
  }
}
```

### POST /api/password/reset-request

**Request password reset token**

```bash
curl -X POST http://localhost:3000/api/password/reset-request \
  -H "Content-Type: application/json" \
  -d '{"email": "user@example.com"}'
```

**Response (200)**:

```json
{
  "success": true,
  "data": {
    "message": "Password reset email sent",
    "resetToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

### POST /api/password/reset-confirm

**Confirm password reset with token**

```bash
curl -X POST http://localhost:3000/api/password/reset-confirm \
  -H "Content-Type: application/json" \
  -d '{
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "email": "user@example.com",
    "newPassword": "NewPassword@456",
    "confirmPassword": "NewPassword@456"
  }'
```

**Response (200)**:

```json
{
  "success": true,
  "data": {
    "message": "Password has been reset successfully"
  }
}
```

### POST /api/password/strength

**Check password strength**

```bash
curl -X POST http://localhost:3000/api/password/strength \
  -H "Content-Type: application/json" \
  -d '{"password": "MyPassword@123"}'
```

**Response (200)**:

```json
{
  "success": true,
  "data": {
    "score": 4,
    "strength": "Good",
    "meetsRequirements": true,
    "feedback": [
      "Password is good",
      "Consider adding a few more characters for extra security"
    ],
    "requirements": {
      "minLength": true,
      "uppercase": true,
      "lowercase": true,
      "numbers": true,
      "symbols": true
    }
  }
}
```

### GET /api/password/requirements

**Get password policy requirements**

```bash
curl http://localhost:3000/api/password/requirements
```

**Response (200)**:

```json
{
  "success": true,
  "data": {
    "requirements": "Passwords must...",
    "minLength": 12,
    "maxLength": 128,
    "requireUppercase": true,
    "requireLowercase": true,
    "requireNumbers": true,
    "requireSymbols": true,
    "symbolsAllowed": "!@#$%^&*()"
  }
}
```

### POST /api/password/validate

**Validate password format (without changing)**

```bash
curl -X POST http://localhost:3000/api/password/validate \
  -H "Content-Type: application/json" \
  -d '{"password": "MyPassword@123"}'
```

**Response (200)**:

```json
{
  "success": true,
  "data": {
    "valid": true,
    "errors": []
  }
}
```

### POST /api/password/generate-temporary

**Generate temporary password (admin only)**

```bash
curl -X POST http://localhost:3000/api/password/generate-temporary \
  -H "Authorization: Bearer ADMIN-JWT-TOKEN"
```

**Response (200)**:

```json
{
  "success": true,
  "data": {
    "tempPassword": "aBc@123456789",
    "expiresIn": "24 hours",
    "message": "User must change password on next login"
  }
}
```

### GET /api/password/history

**Get password change history**

```bash
curl http://localhost:3000/api/password/history \
  -H "Authorization: Bearer YOUR-JWT-TOKEN"
```

**Response (200)**:

```json
{
  "success": true,
  "data": {
    "history": {
      "count": 3,
      "preventReuseCount": 5,
      "message": "Password cannot be reused within 5 recent passwords"
    }
  }
}
```

---

## API Versioning

### URL Patterns

#### v1.0 Endpoint

```
GET /api/v1.0/users
POST /api/v1.0/loans
```

#### v2.0 Endpoint

```
GET /api/v2.0/users
POST /api/v2.0/loans
```

#### Latest Endpoint

```
GET /api/latest/users
```

### Version Header

```bash
curl http://localhost:3000/api/users \
  -H "Api-Version: 1.0"
```

### Version Response Headers

```http
Api-Version: 1.0
Deprecation: false
Sunset: Wed, 01 Jan 2025 00:00:00 GMT
Link: </api/v2.0/users>; rel="successor-version"
```

---

## Redis Integration

### Caching

- **TTL**: Specify cache duration in seconds
- **Hit Rate**: Tracked automatically
- **Invalidation**: Automatic on expiration

### Session Storage

- **Persistence**: Redis session store enabled
- **TTL**: 30-day session timeout
- **Security**: Encrypted session data

### Pub/Sub Events

**Published Events**:

- `loan:created`, `loan:updated`, `loan:closed`
- `user:registered`, `user:updated`
- `vault:deposit`, `vault:withdrawal`
- `system:health`, `system:alert`

### Performance

- **Cache Operations**: < 10ms
- **Session Retrieval**: < 50ms
- **Pub/Sub Publish**: < 100ms
- **Connection Pool**: Auto-managed (10 connections default)

---

## Error Responses

### 400 Bad Request

```json
{
  "error": "Password does not meet complexity requirements",
  "requirements": [
    "Password must contain at least 12 characters",
    "Password must contain an uppercase letter"
  ]
}
```

### 401 Unauthorized

```json
{
  "error": "Invalid MFA code"
}
```

### 429 Too Many Requests

```json
{
  "error": "Too many attempts. Please try again later."
}
```

### 500 Internal Server Error

```json
{
  "error": "Failed to process request"
}
```

---

## Authentication Headers

All protected endpoints require:

```bash
Authorization: Bearer YOUR-JWT-TOKEN
```

Token format:

```
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiJ1c2VyLTEyMyIsImlhdCI6MTcwMzAxNzIwMH0.signature
```

---

## Rate Limiting

| Endpoint         | Limit     | Window        |
| ---------------- | --------- | ------------- |
| MFA verification | 10/min    | 60 seconds    |
| Password reset   | 3/hour    | 3600 seconds  |
| Password change  | 5/day     | 86400 seconds |
| API endpoints    | 1000/hour | 3600 seconds  |

---

## Examples

### Complete MFA Enrollment Workflow

```bash
# 1. Start enrollment
RESPONSE=$(curl -X POST http://localhost:3000/api/mfa/enroll \
  -H "Authorization: Bearer TOKEN")

# 2. User scans QR code with authenticator app
# 3. App generates 6-digit code (123456)

# 4. Verify enrollment
curl -X POST http://localhost:3000/api/mfa/verify-enrollment \
  -H "Authorization: Bearer TOKEN" \
  -d '{"code": "123456"}'
```

### Complete Password Reset Workflow

```bash
# 1. Request reset
RESET=$(curl -X POST http://localhost:3000/api/password/reset-request \
  -H "Content-Type: application/json" \
  -d '{"email": "user@example.com"}')

# Extract token from email

# 2. Confirm reset with new password
curl -X POST http://localhost:3000/api/password/reset-confirm \
  -H "Content-Type: application/json" \
  -d '{
    "token": "TOKEN_FROM_EMAIL",
    "email": "user@example.com",
    "newPassword": "NewPassword@456",
    "confirmPassword": "NewPassword@456"
  }'
```

---

## REST API Compliance

- ✅ RESTful endpoint design
- ✅ Proper HTTP status codes
- ✅ JSON request/response bodies
- ✅ Request validation
- ✅ Error handling
- ✅ Authentication & authorization
- ✅ Rate limiting
- ✅ CORS support
- ✅ API versioning
- ✅ Comprehensive logging

---

**API Version**: 1.0 & 2.0 Beta  
**Last Updated**: December 19, 2024  
**Status**: Production Ready
