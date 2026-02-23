# Phase 4: Operations & Maintenance Manual

**Date**: February 23, 2026
**Version**: 1.0
**Audience**: Developers, DevOps, Operations Team

---

## Table of Contents

1. [System Architecture](#system-architecture)
2. [Core Components](#core-components)
3. [API Operations](#api-operations)
4. [Background Jobs](#background-jobs)
5. [Monitoring & Alerting](#monitoring--alerting)
6. [Troubleshooting](#troubleshooting)
7. [Maintenance Tasks](#maintenance-tasks)

---

## System Architecture

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Client Applications                        │
│              (Web, Mobile, Third-party Apps)                  │
└──────────────┬──────────────────────────────────────────────┘
               │
       ┌─────────────────────┐
       │   API Load         │
       │   Balancer         │
       └──────────┬──────────┘
                  │
    ┌─────────────────────────────────────┐
    │     Express.js Backend Server        │
    │  (with HTTP + WebSocket support)    │
    └──────────────┬──────────────────────┘
                   │
    ┌──────────────────────────────────────────────┐
    │           Core Services (Phase 4)             │
    │                                              │
    │  • SecretsManager (Encryption/Rotation)      │
    │  • DatabaseRouter (Read/Write Splitting)     │
    │  • WebSocketManager (Real-time Updates)      │
    │  • WebhookManager (Event Publishing)         │
    │  • OAuth2Provider (Authentication)           │
    │  • MetricsCollector (Monitoring)            │
    │  • AnalyticsEngine (Business Intelligence)   │
    └──────────────┬───────────────────────────────┘
                   │
    ┌──────────────────────────────────────┐
    │      Data Layer                      │
    │                                      │
    │  ┌────────────────────────────────┐  │
    │  | Primary PostgreSQL Database    │  │
    │  └────────────────────────────────┘  │
    │  ┌────────────────────────────────┐  │
    │  | Read Replica 1                 │  │
    │  └────────────────────────────────┘  │
    │  ┌────────────────────────────────┐  │
    │  | Read Replica 2                 │  │
    │  └────────────────────────────────┘  │
    │  ┌────────────────────────────────┐  │
    │  | Redis Cache (Sessions, Tokens) │  │
    │  └────────────────────────────────┘  │
    └──────────────┬───────────────────────┘
                   │
    ┌──────────────────────────────────────┐
    │      External Integrations           │
    │                                      │
    │  • Bitcoin Network                   │
    │  • Arbitrum Network (USDC Loans)    │
    │  • Webhook Endpoints (Customer)      │
    └──────────────────────────────────────┘
```

### Request Flow

```
Client Request
    ↓
API Gateway (Load Balancer)
    ↓
Express Server
    ├→ Authentication (JWT/OAuth2)
    ├→ Rate Limiting
    ├→ Request Logging
    ↓
Route Handler
    ├→ Input Validation
    ├→ Authorization
    ↓
Service Layer
    ├→ SecretsManager (if secret access)
    ├→ WebSocketManager (if real-time broadcast)
    ├→ WebhookManager (if async events)
    ↓
DatabaseRouter
    ├→ Route to Primary (for writes)
    └→ Route to Replica (for reads)
    ↓
PostgreSQL + Redis
    ↓
Response
    └→ Client
```

---

## Core Components

### 1. SecretsManager

**Purpose**: Secure storage and management of sensitive credentials

**Key Operations**:

```typescript
// Store a secret
const secretId = await secretsManager.storeSecret(
  "api_key",
  "sk_live_xxx",
  { expiresIn: 90 * 24 * 60 * 60 * 1000 }, // 90 days
);

// Retrieve secret
const secret = await secretsManager.getSecret(secretId);

// Rotate secret
await secretsManager.rotateSecret(secretId, "sk_live_new_xxx");

// Get audit log
const logs = await secretsManager.getAuditLog(secretId);
```

**Encryption Details**:

- Algorithm: AES-256-CBC
- Key Derivation: PBKDF2 (100,000 iterations)
- Storage: Encrypted in database
- Access: Logged in audit trail

**Auto-Rotation**:

- Runs daily (4 AM UTC)
- Rotates secrets older than 90 days
- Creates new version automatically
- Notifies user of rotation

### 2. DatabaseRouter

**Purpose**: Route queries to appropriate database (primary or replicas)

**Key Operations**:

```typescript
// Write query (always goes to primary)
await dbRouter.write(
  "INSERT INTO vaults (user_id, multisig_address) VALUES ($1, $2)",
  [userId, address],
);

// Read query (goes to replica with fallback)
const vaults = await dbRouter.read("SELECT * FROM vaults WHERE user_id = $1", [
  userId,
]);

// Check replica health
const health = await dbRouter.healthCheck();
// { primary: 'ok', replica1: 'ok', replica2: 'lag >1s' }

// Get replication lag
const lag = await dbRouter.getReplicationLag("replica1");
// 250ms
```

**Configuration**:

```env
DATABASE_URL=postgresql://primary:5432/lenda
DB_REPLICA_1_URL=postgresql://replica1:5432/lenda
DB_REPLICA_2_URL=postgresql://replica2:5432/lenda
DB_POOL_SIZE=20
DB_QUERY_TIMEOUT=30000  # 30 seconds
```

**Failover Behavior**:

- Read requests fail over to primary if all replicas down
- Write requests only go to primary
- Connection pooling maintains 20 connections per database
- Automatic retry on transient failures

### 3. WebSocketManager

**Purpose**: Real-time bidirectional communication with clients

**Key Operations**:

```typescript
// Subscribe to channel
wsManager.subscribe(sessionId, "loans:user_123", {
  filters: { status: "active" },
});

// Broadcast to channel
wsManager.broadcastToChannel("loans:user_123", {
  type: "loan.created",
  data: { loanId: "loan_123", amount: 5.0 },
});

// Broadcast to single user
wsManager.broadcastToUser("user_123", {
  type: "notification",
  message: "Your loan was liquidated",
});

// Get presence
const activeCount = wsManager.getActiveUsersCount();
```

**Channels**:

- `vaults` - All vault operations
- `vaults:{vaultId}` - Specific vault updates
- `loans` - All loan operations
- `loans:{loanId}` - Specific loan updates
- `liquidations` - Liquidation events
- `prices` - Price feed updates
- `user:{userId}` - User-specific notifications

**Lifecycle**:

```
Client Connects
    ↓
Session Registered (session_id, user_id, ws)
    ↓
Client subscribes to channels
    ↓
Receives messages via broadcast
    ↓
Client Disconnects
    ↓
Session Cleaned up
```

### 4. WebhookManager

**Purpose**: Asynchronous event delivery to external systems

**Key Operations**:

```typescript
// Register webhook
const webhookId = await webhookManager.registerWebhook(
  userId,
  "https://api.customer.com/webhook",
  ["loan.created", "liquidation.initiated"],
  { maxRetries: 5, backoffMs: 1000 },
);

// Publish event
await webhookManager.publishEvent("loan.created", {
  loanId: "loan_123",
  amount: 5.0,
  collateralId: "col_456",
});

// Check delivery logs
const logs = await webhookManager.getDeliveryLogs(webhookId, 100);
// [
//   { id: 'del_1', status: 'success', timestamp: '...' },
//   { id: 'del_2', status: 'failed', retryCount: 3, ... }
// ]

// Retry failed delivery
await webhookManager.retryDelivery("del_2");
```

**Event Types**:

```
vault.created        - New vault created
vault.deleted        - Vault deleted

loan.created         - New loan originated
loan.repaid          - Loan repaid in full
loan.liquidated      - Loan liquidated

liquidation.initiated    - Liquidation started
liquidation.success      - Liquidation completed
liquidation.failed       - Liquidation failed

price.updated        - Price feed updated
system.error         - Critical system error
```

**Retry Policy**:

```
Attempt 1: Immediate
Attempt 2: +1s
Attempt 3: +2s
Attempt 4: +4s
Attempt 5: +8s
Attempt 6: +16s (max)
```

**Signature Verification**:

```typescript
// Client verifies webhook signature
const signature = request.headers["x-webhook-signature"];
const timestamp = request.headers["x-webhook-timestamp"];
const secret = crypto
  .createHmac("sha256", webhookSecret)
  .update(`${timestamp}.${JSON.stringify(payload)}`)
  .digest("hex");

if (signature !== secret) {
  // Reject as invalid
}
```

### 5. OAuth2Provider

**Purpose**: Third-party application authentication and authorization

**Key Operations**:

```typescript
// Register OAuth client
const client = await oauth2.registerClient({
  name: "Mobile App",
  redirectUris: ["lendamobile://auth/callback"],
  scopes: ["openid", "profile", "vaults", "loans"],
});
// Returns: { clientId, clientSecret, ...config }

// Authorization code flow
const code = await oauth2.createAuthorizationCode(
  clientId,
  userId,
  redirectUri,
  scopes,
);

// Exchange code for tokens
const tokens = await oauth2.exchangeAuthorizationCode(
  code,
  clientId,
  clientSecret,
  redirectUri,
);
// Returns: { accessToken, refreshToken, idToken, expiresIn }

// Refresh access token
const newTokens = await oauth2.refreshAccessToken(refreshToken, clientId);

// Get user info
const userInfo = await oauth2.getUserInfo(accessToken);
// Returns: { sub, name, email, picture, ... }
```

**OAuth Scopes**:

- `openid` - OpenID Connect
- `profile` - User profile info
- `email` - Email address
- `vaults` - Vault management
- `loans` - Loan operations
- `admin` - Admin operations
- `offline_access` - Refresh token

**Token Lifetimes**:

- Access Token: 1 hour
- Refresh Token: 7 days
- Authorization Code: 10 minutes

### 6. MetricsCollector

**Purpose**: Application metrics collection and export

**Key Operations**:

```typescript
// Record HTTP request
metrics.recordHttpRequest("POST", "/api/vaults", 201, 245);

// Record database query
metrics.recordDbQuery("SELECT * FROM vaults", 89, true);

// Record cache operation
metrics.recordCacheOperation(true); // true = hit, false = miss

// Record business metric
metrics.incrementCounter("loans_created_total", 1);
metrics.setGauge("active_loans", 156);

// Export metrics
const prometheusText = metrics.getMetricsText();
const jsonMetrics = metrics.getMetricsJSON();
```

**Pre-configured Metrics**:

```
HTTP Metrics:
- http_requests_total
- http_request_errors_total
- http_request_duration_seconds (histogram)

Database Metrics:
- db_queries_total
- db_query_errors_total
- db_query_duration_seconds
- db_connections_active
- db_connections_idle

Cache Metrics:
- cache_hits_total
- cache_misses_total
- cache_hit_ratio (gauge)

Business Metrics:
- loans_created_total
- loans_repaid_total
- loans_liquidated_total
- active_loans (gauge)
- total_tvl_usd (gauge)

WebSocket Metrics:
- websocket_connections_active
- websocket_messages_total
```

**Export Format** (Prometheus):

```
# HELP http_requests_total Total HTTP requests
# TYPE http_requests_total counter
http_requests_total{method="POST",path="/api/vaults",status="201"} 42

# HELP active_loans Current active loans
# TYPE active_loans gauge
active_loans 156
```

### 7. AnalyticsEngine

**Purpose**: Business intelligence and analytics calculations

**Key Operations**:

```typescript
// User analytics
const userAnalytics = await analytics.getUserAnalytics("day");
/*
{
  totalUsers: 5432,
  activeUsers: 1200,
  newUsersToday: 45,
  newUsersThisWeek: 320,
  averageSessionDuration: 1250, // seconds
  userRetention: {
    day1: 0.78,  // 78%
    day7: 0.45,
    day30: 0.12
  }
}
*/

// Loan analytics
const loanAnalytics = await analytics.getLoanAnalytics("week");
/*
{
  totalLoansCreated: 1200,
  totalLoansRepaid: 450,
  totalLoansLiquidated: 23,
  averageLoanAmount: 1.5, // BTC
  averageLoanDuration: 45, // days
  totalVolumeUSD: 2500000,
  liquidationRate: 0.019, // 1.9%
  averageLTV: 0.42 // 42%
}
*/

// Liquidation analytics
const liquidationData = await analytics.getLiquidationAnalytics();
/*
{
  totalLiquidations: 234,
  successfulLiquidations: 221,
  failedLiquidations: 13,
  averageRecoveryTime: 3.2, // hours
  totalLossesUSD: 45000,
  lossCoverage: 0.95 // 95% recovered
}
*/

// Generate daily report
const report = await analytics.generateDailyReport();
// Sent via email, cached in database
```

**Caching**:

- 5-minute TTL for analytics data
- Cache-busting on new events
- Manual cache clear available via API

**Report Schedule**:

- Daily reports generated at 00:00 UTC
- Email sent to admin users
- Stored in database for historical analysis

---

## API Operations

### Authentication

**JWT Token Format**:

```
Header: Authorization: Bearer <jwt_token>

Token Contents:
{
  "sub": "user_123",
  "iat": 1708657200,
  "exp": 1708744800,
  "scope": "vaults loans",
  "aud": "lenda_api"
}
```

**Token Refresh**:

```bash
POST /api/auth/refresh
{
  "refreshToken": "refresh_token_value"
}
```

**OAuth2 Token**:

```bash
POST /api/oauth/token
Content-Type: application/x-www-form-urlencoded

grant_type=authorization_code&code=CODE&clientId=CLIENT&clientSecret=SECRET&redirectUri=REDIRECT
```

### Rate Limiting

**Default Limits**:

- 100 requests per minute per user
- 1000 requests per minute per IP
- WebSocket: 100 messages per minute per connection

**Rate Limit Headers**:

```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 87
X-RateLimit-Reset: 1708657260
```

### Error Handling

**Standard Error Response**:

```json
{
  "error": "INSUFFICIENT_COLLATERAL",
  "message": "Your collateral ratio is too low",
  "code": 400,
  "requestId": "req_123_xyz",
  "timestamp": "2024-02-23T18:45:00Z",
  "details": {
    "required": 1.5,
    "current": 1.2
  }
}
```

**Common Error Codes**:

- `400` - Bad Request
- `401` - Unauthorized
- `403` - Forbidden
- `404` - Not Found
- `429` - Rate Limited
- `500` - Internal Server Error
- `503` - Service Unavailable

---

## Background Jobs

### 1. Secret Auto-Rotation

**Schedule**: Daily at 4 AM UTC

**Process**:

```
Triggered at 04:00:00 UTC
  ↓
Query secrets WHERE rotated_at < 90 days ago
  ↓
For each secret:
  - Generate new version
  - Encrypt with current MASTER_KEY
  - Update rotated_at timestamp
  - Log to audit trail
  - Email user notification
  ↓
Report success/failures
```

**Monitoring**:

```bash
# Check last rotation
curl http://localhost:3000/api/metrics/json | jq '.secrets_rotation_success'

# View logs
grep "secret.rotation" /var/log/lenda/backend.log
```

### 2. Daily Analytics Reports

**Schedule**: Daily at 00:00:00 UTC

**Process**:

```
Triggered at 00:00:00 UTC
  ↓
Generate reports:
  - User analytics (day/week/month)
  - Loan analytics
  - Liquidation analytics
  ↓
Save to analytics_reports table
  ↓
Send email to admin users
  ↓
Cache for API access
```

**Report Contents**:

- User acquisition and retention
- Loan volume and health metrics
- Liquidation rates and losses
- Revenue metrics
- Risk metrics

### 3. Webhook Delivery Processing

**Schedule**: Continuous (every 5 seconds)

**Process**:

```
Every 5 seconds:
  ↓
Query webhook_deliveries WHERE status = 'pending'
  ↓
Check if next_retry_at <= now
  ↓
For each delivery:
  - Attempt HTTP POST
  - Record status (success/failure)
  - If failed: schedule next retry
  - If max retries exceeded: mark failed
  ↓
Clean up old delivery logs (> 30 days)
```

**Delivery Flow**:

```
Event Published
  ↓
Find all matching webhooks
  ↓
Create delivery record (status: pending)
  ↓
Queue for delivery
  ↓
HTTP POST to webhook URL
  ├→ Success (2xx): Mark as success
  └→ Failure: Schedule retry
      ├→ Retry 1: +1s
      ├→ Retry 2: +2s
      ├→ Retry 3: +4s
      ├→ Retry 4: +8s
      ├→ Retry 5: +16s
      └→ Give up: Mark as failed
```

### 4. Database Maintenance

**Schedule**: Daily at 2 AM UTC

**Tasks**:

```
Vacuum and analyze all tables
Create transaction log backups
Vacuum dead tuples from tables
Update table statistics
```

---

## Monitoring & Alerting

### Key Metrics to Monitor

```
Real-time (checked every 1 minute):
- Server response time (p95) < 5s
- Error rate < 1%
- Database connection pool < 80% full
- WebSocket connection count
- Webhook delivery queue size

Hourly (checked every hour):
- Database replication lag < 1s
- Cache hit ratio > 70%
- Disk usage < 80%

Daily (checked daily):
- Backup completion status
- Database size growth < 5GB/day
- User growth metrics
- Loan volume metrics
```

### Alert Rules

```
CRITICAL:
- Server down (health check fails)
- Database unavailable
- Replication lag > 10s
- Disk usage > 90%
- Error rate > 5%

WARNING:
- Response time p95 > 5s
- Error rate > 1%
- Replication lag > 1s
- Cache hit ratio < 60%
- Webhook failures > 5%

INFO:
- Daily report generated
- Secret rotated
- Metrics updated
```

### Prometheus Queries

```
# API Error Rate
rate(http_request_errors_total[5m]) / rate(http_requests_total[5m])

# Database Query Performance (p95)
histogram_quantile(0.95, http_request_duration_seconds)

# WebSocket Connections
websocket_connections_active

# Webhook Delivery Success Rate
rate(webhook_deliveries_success_total[1m]) / rate(webhook_deliveries_total[1m])

# Cache Hit Ratio
cache_hits_total / (cache_hits_total + cache_misses_total)

# Active Loans
loans_active_count
```

---

## Troubleshooting

### WebSocket Connection Issues

**Problem**: WebSocket connections dropping immediately

**Diagnosis**:

```bash
# Check server logs
tail -f /var/log/lenda/backend.log | grep -i websocket

# Check for JWT token expiry
curl -H "Authorization: Bearer TOKEN" http://localhost:3000/api/status

# Test WebSocket connection
wscat -c ws://localhost:3000 -H "Authorization: Bearer TOKEN"
```

**Solutions**:

1. Verify JWT token is not expired
2. Check CORS configuration
3. Ensure WebSocket server is running (check port 3000)
4. Review firewall rules (WebSocket upgrade may be blocked)

### Webhook Delivery Failures

**Problem**: Webhooks stuck in retry loop

**Diagnosis**:

```sql
SELECT id, status, retry_count, failure_reason
FROM webhook_deliveries
WHERE status = 'failed' AND retry_count >= 5
LIMIT 10;
```

**Solutions**:

1. Check webhook URL is accessible
2. Verify signature algorithm matches client
3. Check request timeout (default 10s)
4. Verify webhook secret hasn't changed

### Database Replication Lag

**Problem**: Replication lag > 5s

**Diagnosis**:

```sql
SELECT * FROM pg_stat_replication;
SELECT DATE_TRUNC('second', (pg_last_wal_receive_lsn() - '0/0')::text::pg_lsn)/1200
  AS age_minutes FROM (SELECT 1) t;
```

**Solutions**:

1. Check network connectivity between primary and replicas
2. Monitor primary write load
3. Increase replica resources (CPU/memory)
4. Optimize slow queries on primary

### OAuth2 Token Issues

**Problem**: Token exchange fails

**Diagnosis**:

```bash
# Check client registration
SELECT * FROM oauth_clients WHERE id = 'client_id';

# Check authorization code
SELECT * FROM oauth_authorization_codes WHERE code = 'auth_code';
```

**Solutions**:

1. Verify clientId matches registered client
2. Check redirect_uri matches registered value
3. Ensure system clock is synchronized
4. Verify client secret hasn't changed

---

## Maintenance Tasks

### Weekly Maintenance

```
Monday:
- Review security audit logs
- Check backup integrity
- Review error rates

Wednesday:
- Optimize database queries
- Analyze query execution plans
- Archive old logs

Friday:
- Full backup verification
- Capacity planning review
- Performance regression testing
```

### Monthly Maintenance

```
1st: Security assessment
     - Review access logs
     - Check certificate expiration
     - Password rotation

2nd: Database maintenance
     - Reindex frequently
     - Update statistics
     - Check corruption

3rd: Performance review
     - Analyze slow queries
     - Review cache efficiency
     - Identify bottlenecks

4th: System updates
     - Apply security patches
     - Update dependencies
     - Test updates in staging
```

### Quarterly Maintenance

```
- Full disaster recovery test
- Load testing with production data
- Security penetration test
- Architecture review
- Capacity planning
```

---

## Support & Escalation

**On-Call Engineer Responsibilities**:

1. Monitor critical metrics
2. Respond to alerts within 5 minutes
3. Escalate to senior engineer if unresolved in 30 minutes
4. Document incident and resolution
5. Post-incident review within 24 hours

**Escalation Path**:

1. First responder investigates
2. After 15 min → escalate to team lead
3. After 30 min → escalate to engineering manager
4. After 60 min → escalate to CTO

---

## Emergency Procedures

### Server Restart

```bash
# Graceful restart
systemctl restart lenda-backend

# Force restart
systemctl kill -s 9 lenda-backend
systemctl restart lenda-backend

# Check status
systemctl status lenda-backend
```

### Database Recovery

```bash
# From backup
pg_restore -h localhost -U lenda -d lenda_db latest_backup.sql

# Check recovery
psql -h localhost -U lenda -d lenda_db -c "SELECT count(*) FROM users;"
```

### Certificate Renewal

```bash
# Manual renewal
certbot renew --force-renewal

# Check expiration
openssl x509 -enddate -noout -in /etc/ssl/lenda.crt
```

---

Phase 4 is fully operational. All systems are monitored and ready for production. 🚀
