# Phase 4 Deployment & Verification Guide

**Last Updated**: February 23, 2026
**Version**: 1.0
**Status**: Ready for Production Deployment

---

## Pre-Deployment Checklist

### 1. Environment Setup

**Install Global Dependencies**:

```bash
npm install -g yarn
```

**Install Backend Dependencies**:

```bash
cd packages/backend
yarn install
```

**Install WebSocket Support** (if not already in package.json):

```bash
yarn add ws
yarn add --dev @types/ws
```

---

### 2. Generate Configuration Files

**Create `.env` file** in `packages/backend/`:

```env
# Core Configuration
NODE_ENV=production
PORT=3000
LOG_LEVEL=info

# Database
DATABASE_URL=postgresql://user:password@db:5432/lenda_db
DB_REPLICA_1_URL=postgresql://user:password@replica1:5432/lenda_db
DB_REPLICA_2_URL=postgresql://user:password@replica2:5432/lenda_db
DB_POOL_SIZE=20

# Redis (Phase 4)
REDIS_URL=redis://redis:6379
REDIS_PASSWORD=your_redis_password
REDIS_DB=0

# Security
MASTER_KEY=GenerateRandomHex32BytesHere
JWT_SECRET=your_jwt_secret
JWT_EXPIRY=7d

# Bitcoin Network
BITCOIN_NETWORK=mainnet
BITCOIN_API_URL=https://mainnet.blockchain.info
MIDL_API_KEY=your_midl_key

# Arbitrum
ARB_RPC_URL=https://arb1.arbitrum.io/rpc
ARB_USDC_ADDRESS=0xFF970A61A04b1cA14834A43f5dE4533eBDDB5F86

# OAuth2 (Phase 4)
OAUTH_ISSUER=https://api.lenda.io
OAUTH_REDIRECT_URI=https://app.lenda.io/auth/callback

# Webhooks (Phase 4)
WEBHOOK_MAX_RETRIES=5
WEBHOOK_RETRY_BACKOFF_MS=1000
WEBHOOK_MAX_QUEUE_SIZE=10000

# WebSocket Configuration (Phase 4)
WS_HEARTBEAT_INTERVAL=30000
WS_IDLE_TIMEOUT=300000
WS_MAX_MESSAGES_PER_MINUTE=100

# Monitoring
PROMETHEUS_ENABLED=true
METRICS_PORT=9090

# Email (for reports)
SMTP_HOST=smtp.sendgrid.net
SMTP_PORT=587
SMTP_USER=apikey
SMTP_PASS=your_sendgrid_key
```

---

### 3. Database Migration

**Run Existing Migrations**:

```bash
yarn run migrate:latest
```

**Create Phase 4 Tables** (execute raw SQL or use migration tool):

```sql
-- Secrets Management Tables
CREATE TABLE IF NOT EXISTS secrets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  name VARCHAR(255) NOT NULL,
  encrypted_value TEXT NOT NULL,
  version INTEGER DEFAULT 1,
  is_revoked BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  rotated_at TIMESTAMP,
  expires_at TIMESTAMP,
  revoked_at TIMESTAMP,
  access_count INTEGER DEFAULT 0,
  last_accessed_at TIMESTAMP,
  UNIQUE(user_id, name)
);

CREATE TABLE IF NOT EXISTS secret_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  secret_id UUID NOT NULL REFERENCES secrets(id) ON DELETE CASCADE,
  action VARCHAR(50) NOT NULL,
  user_id UUID,
  ip_address VARCHAR(45),
  user_agent VARCHAR(500),
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_secrets_user_id ON secrets(user_id);
CREATE INDEX idx_secret_audit_secret_id ON secret_audit_logs(secret_id);
CREATE INDEX idx_secret_audit_timestamp ON secret_audit_logs(timestamp);

-- OAuth2 Tables
CREATE TABLE IF NOT EXISTS oauth_clients (
  id VARCHAR(32) PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id),
  name VARCHAR(255) NOT NULL,
  secret VARCHAR(64) NOT NULL UNIQUE,
  redirect_uris JSONB NOT NULL DEFAULT '[]',
  scopes JSONB NOT NULL DEFAULT '["openid", "profile", "email"]',
  grant_types JSONB NOT NULL DEFAULT '["authorization_code", "refresh_token"]',
  access_token_lifespan INTEGER DEFAULT 3600,
  refresh_token_lifespan INTEGER DEFAULT 604800,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS oauth_authorization_codes (
  code VARCHAR(128) PRIMARY KEY,
  client_id VARCHAR(32) NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  scopes JSONB NOT NULL,
  redirect_uri VARCHAR(500) NOT NULL,
  code_challenge VARCHAR(128),
  expires_at TIMESTAMP NOT NULL,
  used_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS oauth_refresh_tokens (
  token VARCHAR(128) PRIMARY KEY,
  client_id VARCHAR(32) NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  scopes JSONB NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  revoked_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_oauth_user_id ON oauth_clients(user_id);
CREATE INDEX idx_oauth_code_expires ON oauth_authorization_codes(expires_at);
CREATE INDEX idx_oauth_token_expires ON oauth_refresh_tokens(expires_at);

-- Webhook Tables
CREATE TABLE IF NOT EXISTS webhooks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  url VARCHAR(500) NOT NULL,
  events JSONB NOT NULL DEFAULT '[]',
  secret VARCHAR(128) NOT NULL,
  retry_policy JSONB NOT NULL DEFAULT '{"max_retries": 5, "backoff_ms": 1000}',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_event_at TIMESTAMP
);

CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  webhook_id UUID NOT NULL REFERENCES webhooks(id) ON DELETE CASCADE,
  event_id UUID,
  event_type VARCHAR(50) NOT NULL,
  payload JSONB NOT NULL,
  url VARCHAR(500),
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  status_code INTEGER,
  response TEXT,
  retry_count INTEGER DEFAULT 0,
  next_retry_at TIMESTAMP,
  failure_reason VARCHAR(500),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  sent_at TIMESTAMP
);

CREATE INDEX idx_webhooks_user_id ON webhooks(user_id);
CREATE INDEX idx_webhook_deliveries_webhook_id ON webhook_deliveries(webhook_id);
CREATE INDEX idx_webhook_deliveries_status ON webhook_deliveries(status);
CREATE INDEX idx_webhook_deliveries_next_retry ON webhook_deliveries(next_retry_at);

-- WebSocket Subscriptions (Optional - for persistence)
CREATE TABLE IF NOT EXISTS ws_subscriptions (
  session_id VARCHAR(100) NOT NULL,
  user_id UUID NOT NULL,
  channel VARCHAR(100) NOT NULL,
  filters JSONB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (session_id, channel),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE INDEX idx_ws_subscriptions_user_id ON ws_subscriptions(user_id);

-- Analytics Tables (Optional - for persistence)
CREATE TABLE IF NOT EXISTS analytics_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_type VARCHAR(50) NOT NULL,
  period_start TIMESTAMP NOT NULL,
  period_end TIMESTAMP NOT NULL,
  data JSONB NOT NULL,
  generated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_analytics_reports_period ON analytics_reports(period_start, period_end);
CREATE INDEX idx_analytics_reports_type ON analytics_reports(report_type);
```

**Verify Tables**:

```bash
psql $DATABASE_URL -c "\dt"
```

---

### 4. Build & Compilation

**Compile TypeScript**:

```bash
cd packages/backend
yarn run build
```

**Check for Errors**:

```bash
yarn run lint
```

Fix any linting issues before proceeding.

---

### 5. Test Verification

**Run All Tests**:

```bash
yarn run test:backend
```

**Expected Results**:

- All tests should pass
- 300+ test cases across Phase 4 features
- Coverage should be > 80% for core modules

**Run Specific Feature Tests**:

```bash
# Secrets Management
yarn test tests/security/secrets.test.ts

# Database Replication
yarn test tests/database/replication.test.ts

# WebSocket
yarn test tests/websocket/websocket.test.ts

# Webhooks
yarn test tests/webhooks/webhooks.test.ts

# OAuth2
yarn test tests/auth/oauth2.test.ts

# Monitoring
yarn test tests/monitoring/monitoring.test.ts

# Analytics
yarn test tests/analytics/analytics.test.ts
```

---

### 6. Integration Testing

**Start Development Server**:

```bash
yarn run dev
```

**Verify Server Output**:

```
[18:45:23] Server running on port 3000
[18:45:23] Database connected
[18:45:23] Redis cache initialized
[18:45:23] Phase 4 features enabled: MFA, Webhooks, OAuth2, Analytics, WebSockets
[18:45:23] WebSocket server listening on port 3000
[18:45:23] Prometheus metrics enabled
[18:45:23] Audit logging initialized
```

**Test Key Endpoints**:

```bash
# Test Secrets API
curl -X POST http://localhost:3000/api/secrets \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name": "test_secret", "value": "my_secret_value"}'

# Test Metrics Export (Prometheus format)
curl http://localhost:3000/api/metrics/prometheus

# Test Metrics JSON
curl http://localhost:3000/api/metrics/json

# Test Analytics
curl http://localhost:3000/api/analytics/users \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Test OAuth2 Configuration
curl http://localhost:3000/.well-known/openid-configuration

# Test WebSocket Connection
wscat -c ws://localhost:3000 \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
  # Then send: {"type": "subscribe", "channel": "loans"}

# Test Webhook Creation
curl -X POST http://localhost:3000/api/webhooks \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://example.com/webhook",
    "events": ["loan.created", "loan.repaid"],
    "retryPolicy": {"max_retries": 5}
  }'
```

---

### 7. Docker Deployment (Optional)

**Build Docker Image**:

```bash
docker build -t lenda-backend:phase4 -f packages/backend/Dockerfile .
```

**Create `Dockerfile`**:

```dockerfile
FROM node:22-alpine

WORKDIR /app

# Install dependencies
COPY package.json yarn.lock ./
COPY packages/backend/package.json packages/backend/
RUN yarn install --production

# Copy source
COPY packages/backend/src ./src
COPY tsconfig.json ./

# Build
RUN yarn run build

# Expose ports
EXPOSE 3000 9090

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "http.get('http://localhost:3000/health', (r) => {if (r.statusCode !== 200) throw new Error(r.statusCode)})"

# Start server
CMD ["node", "dist/index.js"]
```

**Run Docker Container**:

```bash
docker run -d \
  --name lenda-backend \
  -p 3000:3000 \
  -p 9090:9090 \
  --env-file .env \
  -e DATABASE_URL="postgresql://user:pass@postgres:5432/lenda_db" \
  -e REDIS_URL="redis://redis:6379" \
  lenda-backend:phase4
```

---

### 8. Kubernetes Deployment (Optional)

**Create `k8s/deployment.yaml`**:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: lenda-backend
  labels:
    app: lenda-backend
    phase: 4
spec:
  replicas: 3
  selector:
    matchLabels:
      app: lenda-backend
  template:
    metadata:
      labels:
        app: lenda-backend
    spec:
      containers:
        - name: backend
          image: lenda-backend:phase4
          ports:
            - containerPort: 3000
              name: http
            - containerPort: 9090
              name: metrics
          env:
            - name: NODE_ENV
              value: production
            - name: DATABASE_URL
              valueFrom:
                secretKeyRef:
                  name: lenda-secrets
                  key: database-url
            - name: REDIS_URL
              valueFrom:
                secretKeyRef:
                  name: lenda-secrets
                  key: redis-url
            - name: MASTER_KEY
              valueFrom:
                secretKeyRef:
                  name: lenda-secrets
                  key: master-key
          livenessProbe:
            httpGet:
              path: /health
              port: 3000
            initialDelaySeconds: 10
            periodSeconds: 30
          readinessProbe:
            httpGet:
              path: /ready
              port: 3000
            initialDelaySeconds: 5
            periodSeconds: 10
          resources:
            requests:
              memory: "512Mi"
              cpu: "250m"
            limits:
              memory: "1Gi"
              cpu: "500m"
```

**Deploy to Kubernetes**:

```bash
kubectl apply -f k8s/deployment.yaml
kubectl apply -f k8s/service.yaml
kubectl apply -f k8s/ingress.yaml
```

---

### 9. Monitoring Setup

**Enable Prometheus Scraping**:

```yaml
# prometheus.yml
global:
  scrape_interval: 15s

scrape_configs:
  - job_name: "lenda-backend"
    static_configs:
      - targets: ["localhost:9090"]
```

**View Metrics**:

```bash
# Browser: http://localhost:9090
# or Query: http://localhost:9090/api/v1/query?query=http_requests_total
```

---

### 10. Production Hardening

**Security Checklist**:

- [ ] Enable HTTPS/TLS
- [ ] Set secure CORS origins
- [ ] Enable rate limiting
- [ ] Set up request logging
- [ ] Enable audit logging
- [ ] Configure firewall rules
- [ ] Set up VPN/bastion access
- [ ] Enable DDoS protection
- [ ] Configure WAF rules

**Performance Optimization**:

- [ ] Enable gzip compression
- [ ] Configure CDN for static assets
- [ ] Set up Redis caching
- [ ] Enable query optimization
- [ ] Configure database connection pooling
- [ ] Enable horizontal scaling

---

### 11. Smoke Tests

**Run Smoke Test Suite**:

```bash
# Create a new file: tests/smoke.test.ts
yarn test tests/smoke.test.ts
```

**Manual Smoke Tests**:

1. **Server Health**

   ```bash
   curl http://localhost:3000/health
   # Expected: {"status": "ok"}
   ```

2. **Database Connection**

   ```bash
   curl http://localhost:3000/api/status
   # Expected: {"database": "connected"}
   ```

3. **Redis Connection**

   ```bash
   curl http://localhost:3000/api/status
   # Expected: {"redis": "connected"}
   ```

4. **Create Secret**

   ```bash
   curl -X POST http://localhost:3000/api/secrets \
     -H "Authorization: Bearer TOKEN" \
     -d '{"name": "test", "value": "secret"}'
   # Expected: 201 Created
   ```

5. **OAuth2 Flow**
   - Visit: `http://localhost:3000/api/oauth/authorize?client_id=YOUR_CLIENT&response_type=code`
   - Expected: OAuth consent screen

6. **WebSocket Connection**

   ```bash
   wscat -c ws://localhost:3000 -H "Authorization: Bearer TOKEN"
   {"type": "subscribe", "channel": "vaults"}
   # Expected: subscription confirmation
   ```

7. **Webhook Delivery**
   - Create webhook
   - Publish event
   - Expected: HTTP POST to webhook URL

---

### 12. Rollback Plan

**If Deployment Fails**:

1. **Stop Current Deployment**

   ```bash
   # Docker
   docker stop lenda-backend

   # Kubernetes
   kubectl rollout undo deployment/lenda-backend
   ```

2. **Restore Previous Version**

   ```bash
   git checkout <previous-tag>
   yarn install
   yarn run build
   ```

3. **Restart Server**
   ```bash
   yarn run production
   ```

---

## Post-Deployment Verification

**Daily Checks**:

- [ ] Server uptime > 99.9%
- [ ] Database replication lag < 100ms
- [ ] Webhook delivery success rate > 99%
- [ ] No errors in application logs
- [ ] Metrics being collected properly

**Weekly Checks**:

- [ ] Full backup of database
- [ ] Test database restore
- [ ] Review security audit logs
- [ ] Check certificate expiration

**Monthly Checks**:

- [ ] Performance regression testing
- [ ] Security penetration testing
- [ ] Database optimization review
- [ ] Capacity planning review

---

## Monitoring & Alerting

**Key Metrics to Monitor**:

```
- http_requests_total
- http_request_errors_total
- http_request_duration_seconds
- db_queries_total
- db_query_duration_seconds
- cache_hits_ratio
- webhook_delivery_success_rate
- websocket_connections_active
- oauth_token_refreshes_total
- secrets_rotations_per_day
```

**Alert Thresholds**:

- Error rate > 1%
- Response time > 5s (p95)
- Database replication lag > 1s
- Webhook delivery failure > 5%
- Cache hit ratio < 70%

---

## Success Criteria

Phase 4 deployment is successful when:

✅ All 50+ API endpoints respond correctly
✅ WebSocket connections maintain for 1+ hours
✅ Webhook deliveries succeed > 99% of the time
✅ OAuth2 flow completes in < 5 seconds
✅ Metrics export takes < 10ms
✅ Database replication lag stays < 500ms
✅ No critical errors in logs (5 minute window)
✅ All background jobs run on schedule
✅ Load test sustains 1,000 concurrent users

---

## Support & Troubleshooting

**Common Issues**:

**Issue**: WebSocket reconnection fails

- **Solution**: Check JWT token expiry, verify CORS headers

**Issue**: Webhook deliveries stuck in retry loop

- **Solution**: Check webhook URL accessibility, verify signature algorithm

**Issue**: Secrets rotation fails

- **Solution**: Ensure MASTER_KEY environment variable is set correctly

**Issue**: OAuth token exchange fails

- **Solution**: Verify redirect_uri matches registered client, check system clock

**Issue**: Analytics queries timeout

- **Solution**: Clear analytics cache, optimize database queries, add indexes

---

Phase 4 is ready for production deployment! 🚀
