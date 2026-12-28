# Aegis Cloud - Disaster Recovery

## Recovery Drill Record

| Property | Value |
|---|---|
| Test date | 2026-12-28 |
| Environment | Isolated local Docker |
| Database | PostgreSQL 16 Alpine |
| Backup method | pg_dump custom format |
| Recovery method | pg_restore |
| Test data | Synthetic |
| Result | PASS |

## Recovery Measurements

| Metric | Result |
|---|---|
| Backup size | 32,253 bytes |
| Backup duration | 243 ms |
| Restore duration | 210 ms |
| Database migrations | 4 |
| Tables verified | 6 |

## Recovery Procedure

1. Create an isolated PostgreSQL container.
2. Initialize database roles and schemas.
3. Install the pgcrypto extension.
4. Apply all four database migrations.
5. Register synthetic users.
6. Execute a simulated wallet transfer of INR 25.
7. Generate a logical database backup.
8. Restore into a separate empty database.
9. Compare source and recovered records.
10. Validate database controls and transaction integrity.
11. Remove temporary recovery resources.

## Verified Database Tables

- users
- wallets
- transactions
- ledger_entries
- audit_logs
- notifications

## Security and Integrity Verification

| Control | Result |
|---|---|
| User authentication | PASS |
| Wallet transfer | PASS |
| Restored data equality | PASS |
| Ledger balance integrity | PASS |
| Row-level security | PASS |
| Duplicate transfer protection | PASS |
| Frozen-wallet trigger presence | PASS |
| Restricted application privileges tested | PASS |
| Temporary container cleanup | PASS |

## Reproducing the Drill

Prerequisites include Docker, Node.js and the local
postgres:16-alpine image.

Run from the repository root.

    node scripts/test-disaster-recovery.cjs

A successful execution returns exit code 0.

## AWS Staging Backup Configuration

| Control | Observed configuration |
|---|---|
| Database | Aurora PostgreSQL 17.9 |
| Automated backups | Enabled |
| Backup retention | 1 day |
| Storage encryption | SSE-RDS |
| Automated snapshot encryption | Verified |
| Point-in-time recovery window | Observed |
| Deletion protection | Enabled |
| Snapshot tag propagation | Enabled |
| AWS Backup plan | Not configured |

## Limitations

- The exercise uses synthetic data and a small dataset.
- Source and recovery databases share one temporary server.
- Database roles are prepared separately.
- The measured restore duration excludes infrastructure provisioning.
- PostgreSQL 16 differs from staging Aurora PostgreSQL 17.9.
- Aurora snapshot restoration remains untested.
- Production RTO and RPO have not been established.
- This test does not resolve CKV2_AWS_8.

## Future Recovery Improvements

- Perform an isolated Aurora snapshot restoration exercise.
- Validate point-in-time recovery.
- Test recovery using representative dataset sizes.
- Establish business-approved RTO and RPO objectives.
- Evaluate centralized AWS Backup policies.
- Extend retention before production deployment.
- Repeat recovery testing after significant database changes.
