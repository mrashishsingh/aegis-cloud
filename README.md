# Aegis Cloud

**A simulated INR wallet with a local DevSecOps workflow.** Send funds between test accounts, inspect the two ledger entries for each transfer, and pause a wallet from a separate admin account. All balances are fictional.

[Quick start](#quick-start) · [Transfer checks](#verify-a-transfer) · [API](#api) · [Roadmap](#roadmap)

![Personal wallet with transfer totals and recent activity](docs/images/wallet.png)

## How a transfer works

The browser submits a recipient email, an amount in integer paise and a request ID. PostgreSQL locks the two wallets in a consistent order. One database transaction updates both balances, records the transfer, writes equal and opposite ledger entries, and adds audit events and a notification. Retrying the same request ID with the same details returns the previous outcome. A frozen wallet blocks both incoming and outgoing transfers.

```mermaid
flowchart TD
  B[Browser] -->|localhost 5173| N[Nginx]
  N -->|Static files| F[React build]
  N -->|/api| A[Node.js and Express]
  A -->|Sessions and transfers| P[(PostgreSQL 16)]
  A -->|Limits and history cache| R[(Redis 7.4)]
  P --> W[Wallets and ledger]
  P --> L[Audit events and notifications]
```

| Layer | Implementation |
|---|---|
| Web | React, Vite, Tailwind CSS, React Router and Recharts |
| API | Node.js, Express, Zod, JWT in an HTTP-only cookie |
| Database | PostgreSQL, pgcrypto, row-level security and separate setup, migration and application roles |
| Redis | Shared request limits and a 30-second cache for up to 250 transfer history rows per wallet |
| Runtime | Docker Compose, Nginx reverse proxy, health checks and named volumes |

PostgreSQL supplies the current balance and session status on every wallet read. The cache key includes the wallet ID and ledger entry count. Each transfer changes the key for both participants. The practice wallet at `/demo` runs separately in browser memory.

## Quick start

Use Windows PowerShell, Git, Node.js 24 with npm, and Docker Desktop running Linux containers. Ports 5173, 5432 and 6379 must be available. Run commands from the repository root. The first-time instructions assume fresh volumes and no existing Aegis installation.

### First run only

```powershell
node scripts/init-local.cjs
docker compose up -d --wait postgres redis
npm ci --prefix backend
node backend/config/setupRoles.js
node backend/config/migrate.js
node backend/config/setupAuth.js
node backend/config/setupWallet.js
node backend/config/setupAdmin.js
docker compose up -d --build --wait
```

Stop at any failed command. The admin setup prints a random login and password once. Store them privately. The local initialization script refuses to overwrite existing secrets. Keep the files together with their matching volumes. New passwords cannot unlock an old database.

### Existing installation

```powershell
docker compose up -d --wait
docker compose ps
Invoke-RestMethod http://localhost:5173/api/health
```

Open [Aegis Cloud](http://localhost:5173). Nginx forwards API requests internally. Use `docker compose stop` to stop the stack. Rebuild after editing application code with `docker compose up -d --build --wait`. Removing volumes erases local data.

## Verify a transfer

1. Register two fictional customer accounts in separate browser profiles. Use unique test passwords of at least 12 characters and at most 72 bytes.
2. For a sender registered as `ashish@example.test`, run `node backend/config/setupWallet.js ashish@example.test`. This grants a one-time simulated ₹5,000 opening credit. Substitute the registered sender email if different.
3. Refresh, send ₹500 to the second account and confirm. Starting from zero, expect ₹4,500 for the sender and ₹500 for the recipient.
4. Log in as the administrator in a separate session, freeze the recipient and retry with a new transfer. Verify that both balances stay unchanged. Unfreeze the recipient and check the audit log.

Run the following reconciliation query. Zero rows means every recorded transfer has exactly two entries, with the expected debit and credit.

```powershell
docker compose exec -T postgres psql -U aegis_admin -d aegis_cloud -c "SELECT t.id FROM aegis.transactions t LEFT JOIN aegis.ledger_entries l ON l.transaction_id=t.id GROUP BY t.id HAVING count(l.wallet_id)<>2 OR count(*) FILTER (WHERE l.wallet_id=t.sender_id AND l.delta_paise=-t.amount_paise)<>1 OR count(*) FILTER (WHERE l.wallet_id=t.recipient_id AND l.delta_paise=t.amount_paise)<>1;"
```

### Admin dashboard

![Admin view with wallet status and freeze controls](docs/images/admin.png)

Both screenshots use fictional example records. The dashboard shows all customer wallets and the latest 100 transfers and audit events.

## API

All routes below use the same origin as the website. Send JSON for POST requests. Browser sessions expire after 30 minutes. A new login replaces the previous session for that account.

| Method | Path | Purpose |
|---|---|---|
| GET | /api/health | PostgreSQL and Redis status |
| POST | /api/auth/register | Create a customer and a zero-balance wallet |
| POST | /api/auth/login | Authenticate and set the session cookie |
| GET | /api/auth/me | Read the signed-in profile |
| POST | /api/auth/logout | Invalidate the session |
| GET | /api/auth/wallet | Read balance and transfer history |
| POST | /api/auth/transfer | Send simulated funds using owner, email, amount in paise and requestId |
| GET | /api/auth/admin | Read the administrator report |
| POST | /api/auth/admin/freeze | Set a customer's frozen status with id and frozen |

## Tests and repository hygiene

```powershell
docker compose exec -T backend node scripts/testAuth.js
node scripts/check-staged.cjs
```

The API test creates one fictional account per run. It checks duplicate registration, rejected credentials, wallet access and logout. Look for a cache MISS followed by HIT. The Git check runs Gitleaks on an isolated copy of indexed files, including files already tracked. It skips untracked files and previous commits. Review changes manually as well.

## Scope and limitations

This local HTTP demo uses PostgreSQL roles, application-scoped identity and privileged database functions. It trusts the backend to establish the correct user context. The Redis cache can contain fictional display names and amounts. Use synthetic data only. No real payments, production hosting or compliance certification are included.

## Roadmap

- Add automated GitHub Actions checks with Gitleaks, Checkov and Trivy.
- Provision AWS networking and remote state with OpenTofu.
- Deploy through GitHub OIDC to ECR and ECS Fargate. Verify rollout and rollback.
- Evaluate Aurora PostgreSQL, managed Redis, WAF and CloudWatch. Document recovery drills and costs.
