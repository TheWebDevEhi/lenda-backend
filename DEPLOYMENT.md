# Deployment Guide

## Prerequisites

- Node.js >= 18.0.0
- PostgreSQL 14+
- Bitcoin Testnet or Mainnet RPC access (Midl.xyz recommended)
- Arbitrum RPC access
- Docker (recommended for production)

## Environment Setup

### 1. Database Setup

```bash
# Create PostgreSQL database
createdb lenda_db

# Create PostgreSQL user
createuser lenda_user -P

# Grant permissions
psql -c "ALTER USER lenda_user CREATEDB;"
psql -c "GRANT ALL PRIVILEGES ON DATABASE lenda_db TO lenda_user;"
```

### 2. PgBouncer Installation (Production)

```bash
# Install PgBouncer (macOS)
brew install pgbouncer

# Or (Ubuntu/Debian)
apt-get install pgbouncer

# Configure pgbouncer.ini
[databases]
lenda_db = host=localhost port=5432 dbname=lenda_db

[pgbouncer]
listen_port = 6543
listen_addr = 127.0.0.1
pool_mode = transaction
max_client_conn = 100
default_pool_size = 25

# Start PgBouncer
pgbouncer -d pgbouncer.ini
```

### 3. Environment Configuration

#### Backend (.env)

```bash
# Bitcoin/Midl
MIDL_RPC_URL=https://testnet-rpc.midl.xyz
MIDL_API_KEY=your_midl_api_key

# Arbitrum Sepolia (for testing)
ARBITRUM_RPC_URL=https://sepolia-rollup.arbitrum.io/rpc
ARBITRUM_PRIVATE_KEY=your_private_key_without_0x
USDC_TOKEN_ADDRESS=0xaf88d065e77c8cC2239327C5EDb3A432268e5831
REPAYMENT_WALLET_ADDRESS=0xYourPaymentWallet

# Database
DATABASE_URL=postgresql://lenda_user:password@localhost:5432/lenda_db
PGBOUNCER_URL=postgresql://lenda_user:password@localhost:6543/lenda_db

# Pyth
PYTH_PRICE_SERVICE_URL=https://hermes.pyth.network

# Auditor
AUDITOR_API_URL=http://auditor.internal:3001
AUDITOR_JWT_SECRET=your_long_random_secret_key_here

# Platform
MAX_LTV_PERCENT=70
LIQUIDATION_CHECK_INTERVAL_MINUTES=5

# Server
PORT=3000
NODE_ENV=production
LOG_LEVEL=info
```

#### Auditor (.env)

```bash
# Bitcoin
MIDL_RPC_URL=https://testnet-rpc.midl.xyz

# Pyth
PYTH_PRICE_SERVICE_URL=https://hermes.pyth.network

# Server
PORT=3001
JWT_SECRET=your_long_random_secret_key_here

# Security
AUDITOR_PRIVATE_KEY=your_auditor_key_c_hex_without_0x

# Environment
NODE_ENV=production
LOG_LEVEL=info
```

## Installation

### 1. Clone and Install

```bash
cd lenda
yarn install
```

### 2. Database Migration

```bash
cd packages/backend
npx ts-node src/database/migrations/migrate.ts
```

This will:

- Create all required tables
- Set up indexes
- Initialize migrations table

### 3. Build

```bash
# Build all packages
yarn build

# Or specific package
yarn backend:build
yarn auditor:build
```

## Deployment Architectures

### Development (Single Server)

```
One Server:
├── Backend API (port 3000)
├── Auditor API (port 3001)
├── PostgreSQL
├── PgBouncer
└── Background Jobs
```

```bash
# Terminal 1 - Database
docker run -d \
  --name postgres \
  -e POSTGRES_DB=lenda_db \
  -e POSTGRES_USER=lenda_user \
  -e POSTGRES_PASSWORD=password \
  -p 5432:5432 \
  postgres:14

# Terminal 2 - Backend
cd packages/backend
yarn dev

# Terminal 3 - Auditor
cd packages/auditor
yarn dev
```

### Staging (Separate Services)

```
Server A (Main Backend):
├── Backend API
└── Background Jobs

Server B (Auditor - Isolated):
└── Auditor API

Server C (Database):
├── PostgreSQL
└── PgBouncer
```

### Production (Scalable)

```
Load Balancer
├── Backend Instance 1
├── Backend Instance 2
└── Backend Instance N

Auditor Server (Isolated)
├── Single Instance (no scaling)
└── Backup/failover only

Database Cluster
├── Primary PostgreSQL
├── Replica PostgreSQL
└── PgBouncer Connection Pool
```

## Docker Deployment

### Backend Dockerfile

```dockerfile
FROM node:18-alpine

WORKDIR /app

COPY package.json yarn.lock ./
RUN yarn install --production

COPY packages/backend/dist ./dist

EXPOSE 3000

CMD ["node", "dist/index.js"]
```

### Build and Run

```bash
# Build backend image
docker build -f packages/backend/Dockerfile -t lenda-backend:1.0.0 .

# Run backend
docker run -d \
  --name lenda-backend \
  -p 3000:3000 \
  --env-file packages/backend/.env \
  lenda-backend:1.0.0

# Run auditor
docker run -d \
  --name lenda-auditor \
  -p 3001:3001 \
  --env-file packages/auditor/.env \
  lenda-auditor:1.0.0
```

### Docker Compose

```yaml
version: "3.8"

services:
  postgres:
    image: postgres:14
    environment:
      POSTGRES_DB: lenda_db
      POSTGRES_USER: lenda_user
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data

  backend:
    build:
      context: .
      dockerfile: packages/backend/Dockerfile
    depends_on:
      - postgres
    environment:
      DATABASE_URL: postgresql://lenda_user:${DB_PASSWORD}@postgres:5432/lenda_db
      AUDITOR_API_URL: http://auditor:3001
    ports:
      - "3000:3000"

  auditor:
    build:
      context: .
      dockerfile: packages/auditor/Dockerfile
    environment:
      JWT_SECRET: ${AUDITOR_JWT_SECRET}
    ports:
      - "3001:3001"

volumes:
  postgres_data:
```

## Security Hardening

### Network Security

```bash
# 1. Firewall Configuration
sudo ufw allow 22/tcp      # SSH
sudo ufw allow 3000/tcp    # Backend (restricted IP range)
sudo ufw allow 3001/tcp    # Auditor (restricted to backend only)
sudo ufw deny 5432/tcp     # PostgreSQL (no external access)

# 2. Use VPN/Private Network
# Auditor and Backend should communicate over private network only

# 3. Enable HTTPS
# Use nginx/caddy as reverse proxy with SSL certificates
```

### Key Management

```bash
# 1. Use AWS Secrets Manager
export ARBITRUM_PRIVATE_KEY=$(aws secretsmanager get-secret-value \
  --secret-id arbitrum-key --query 'SecretString')

# 2. Or HashiCorp Vault
export AUDITOR_PRIVATE_KEY=$(vault kv get -field=key secret/auditor)

# 3. Never commit .env files
echo ".env*" >> .gitignore
```

### Database Security

```bash
# 1. Use strong passwords
# Generate: `openssl rand -base64 32`

# 2. Enable SSL connections
# In pgbouncer.ini:
# [pgbouncer]
# client_tls_sslmode = require
# client_tls_certfile = /path/to/cert.pem
# client_tls_keyfile = /path/to/key.pem

# 3. Regular backups
pg_dump -U lenda_user -d lenda_db | gzip > backup.sql.gz

# 4. Encrypted backups
pg_dump -U lenda_user -d lenda_db | \
  openssl enc -aes-256-cbc -salt -out backup.sql.enc
```

## Monitoring & Alerting

### Health Checks

```bash
# Check backend
curl http://localhost:3000/health

# Check auditor
curl http://localhost:3001/health
```

### Logging

```bash
# View backend logs
docker logs -f lenda-backend

# View database logs
docker logs -f postgres

# Centralized logging (ELK Stack)
# Forward logs to ELK for analysis
```

### Metrics

```bash
# Database pool metrics
SELECT
  state,
  COUNT(*) as count
FROM pg_stat_activity
GROUP BY state;

# Check active connections
SELECT count(*) FROM pg_stat_activity WHERE state = 'active';
```

## Upgrading

### Database Migrations

```bash
# Create new migration
touch packages/backend/src/database/migrations/002_add_new_column.sql

# Run migrations
yarn migrate:latest
```

### Zero-Downtime Deployment

```bash
# 1. Deploy new version to staging
yarn build

# 2. Run database migrations
npm run migrate:latest

# 3. Health check staging
curl http://staging:3000/health

# 4. Switch traffic via load balancer

# 5. Monitor for errors
tail -f logs/error.log
```

## Disaster Recovery

### Backup Strategy

```bash
# Daily encrypted backups
0 2 * * * pg_dump -U lenda_user -d lenda_db | \
  openssl enc -aes-256-cbc -salt -out /backups/lenda-$(date +%Y%m%d).sql.enc

# Store backups in S3
aws s3 sync /backups s3://lenda-backups/
```

### Recovery Procedure

```bash
# 1. Restore database
openssl enc -d -aes-256-cbc -in backup.sql.enc | \
  psql -U lenda_user -d lenda_db

# 2. Restart backend services
docker restart lenda-backend lenda-auditor

# 3. Verify health
curl http://localhost:3000/health
```

## Troubleshooting

### Common Issues

| Issue                             | Cause                     | Solution                             |
| --------------------------------- | ------------------------- | ------------------------------------ |
| Database connection timeout       | PgBouncer/PostgreSQL down | Check DB service, restart            |
| Auditor signature fails           | Wrong JWT secret          | Verify AUDITOR_JWT_SECRET matches    |
| Bitcoin watcher not finding UTXOs | RPC endpoint issues       | Test RPC with CLI tools              |
| Liquidation stuck                 | Auditor not responding    | Check auditor service logs           |
| High database connections         | Connection pool exhausted | Scale PgBouncer or add read replicas |

## Performance Tuning

### PostgreSQL

```sql
-- Increase shared buffers
ALTER SYSTEM SET shared_buffers = '256MB';

-- Increase work memory
ALTER SYSTEM SET work_mem = '64MB';

-- Index analysis
ANALYZE;
```

### PgBouncer

```ini
[pgbouncer]
pool_mode = transaction      # Transaction-level pooling
min_pool_size = 10
default_pool_size = 25
reserve_pool_size = 5
reserve_pool_timeout = 3
```

## Compliance & Auditing

- All transactions logged in `psbt_history`
- User actions tracked in `audit_logs`
- Monthly audit trail exports
- Compliance reports generated automatically
