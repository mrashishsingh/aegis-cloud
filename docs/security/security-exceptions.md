# Aegis Cloud Security Exception Register

## 1. Purpose

This register documents infrastructure security findings,
existing controls, residual risks and remediation requirements
for the Aegis Cloud staging environment.

## 2. Scope

- Project: Aegis Cloud
- Environment: Staging
- AWS Region: ap-south-1
- Infrastructure: OpenTofu
- Security Scanner: Checkov
- Assessment Date: 2026-12-28
- Next Review: 2027-01-28

These findings apply to staging only.
Production requires an independent security assessment.

## 3. Exception Management Policy

- Resolve findings through technical controls where practical.
- Record the justification for each proposed exception.
- Document residual risks and compensating controls.
- Review exceptions monthly and before production deployment.
- Remove obsolete exceptions when remediation becomes available.
- Preserve security scanner visibility into unresolved findings.
- Require explicit approval before accepting residual risk.

## 4. Database Security Findings

### AEGIS-SEC-001 - Aurora Storage Encryption

- Checkov ID: CKV_AWS_96
- Resource: aws_rds_cluster.main
- Classification: Scanner representation limitation
- Status: Approved temporary staging exception

#### Assessment

The existing Aurora PostgreSQL cluster uses AWS-owned
storage encryption with StorageEncryptionType set to sse-rds.

AWS reports StorageEncrypted as false for this encryption
mode even though database storage is encrypted at rest.

The current provider schema does not expose the
storage_encryption_type configuration attribute.

#### Existing Controls

- AWS-owned storage encryption
- Private database networking
- Restricted PostgreSQL security group access
- IAM database authentication
- Database deletion protection
- OpenTofu prevent_destroy lifecycle protection

#### Residual Risk

Static scanning cannot independently establish the live
AWS-owned encryption configuration.

#### Runtime Verification Evidence

On 2026-12-28 the staging verifier exited with code 0 in ap-south-1.
The aegis-staging-aurora cluster reported sse-rds.
One available automated snapshot passed the encryption check.
Customer-managed key compliance remains open under AEGIS-SEC-002.

#### Compensating Control

Run the verifier after database changes, restores or migrations.

    node scripts/verify-database-security.cjs

Investigate any nonzero exit code. Keep CKV_AWS_96 visible pending review.

#### Remediation

Verify StorageEncryptionType through the AWS API during
infrastructure reviews and automated compliance checks.

Reference:
https://docs.aws.amazon.com/AmazonRDS/latest/APIReference/API_DBCluster.html

---

### AEGIS-SEC-002 - Aurora Customer-Managed Encryption

- Checkov ID: CKV_AWS_327
- Resource: aws_rds_cluster.main
- Classification: Staging architecture exception
- Status: Approved temporary staging exception

#### Assessment

The existing Aurora cluster uses an AWS-owned encryption key.
Customer-managed encryption requires a planned database
migration and additional key lifecycle management.

#### Existing Controls

- Encryption at rest using an AWS-owned key
- Private database instance
- Restricted network access
- Automated database backups
- Deletion protection

#### Residual Risk

The project cannot independently control key rotation,
key policies or key revocation for the AWS-owned key.

#### Production Remediation

- Provision a dedicated customer-managed KMS key.
- Configure a restricted key policy.
- Enable automatic key rotation.
- Establish key recovery procedures.
- Validate encrypted database migration and restoration.
- Verify application connectivity before cutover.

---

### AEGIS-SEC-003 - PostgreSQL Log Encryption

- Checkov ID: CKV_AWS_158
- Resource: aws_cloudwatch_log_group.postgresql
- Classification: Staging cost optimization
- Status: Approved temporary staging exception

#### Assessment

CloudWatch Logs provides default AES-256-GCM encryption
at rest. A dedicated customer-managed KMS key is deferred
for the staging environment.

#### Existing Controls

- Default CloudWatch Logs encryption
- Seven-day log retention
- Bind parameter logging disabled
- Full statement logging disabled
- Slow query logging threshold of 1000 milliseconds

#### Residual Risk

Customer-controlled encryption key policies are unavailable.
SQL statements containing inline sensitive values may still
appear in database logs.

#### Production Remediation

- Associate a dedicated customer-managed KMS key.
- Restrict key usage to the intended log group.
- Review log access permissions.
- Validate sensitive data handling and redaction.

Reference:
https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/encrypt-log-data-kms.html

---

### AEGIS-SEC-004 - Database Log Retention

- Checkov ID: CKV_AWS_338
- Resource: aws_cloudwatch_log_group.postgresql
- Classification: Staging retention exception
- Status: Approved temporary staging exception

#### Assessment

PostgreSQL logs are retained for seven days to control
staging storage usage and limit unnecessary data retention.

#### Existing Controls

- Centralized PostgreSQL logging
- Slow query logging
- Lock wait logging
- Enhanced Monitoring

#### Residual Risk

Investigations involving events older than seven days
may lack sufficient PostgreSQL log evidence.

#### Production Remediation

Define a retention policy based on operational, security
and applicable compliance requirements. Evaluate retention
of at least 365 days and secure archival options.

---

### AEGIS-SEC-005 - Database Performance Insights

- Checkov ID: CKV_AWS_353
- Resource: aws_rds_cluster_instance.main
- Classification: Staging capacity constraint
- Status: Approved temporary staging exception

#### Assessment

The Aurora Serverless v2 staging database operates between
zero and one ACU with a 300-second automatic pause interval.

AWS recommends a minimum capacity of two ACUs for
Performance Insights.

#### Existing Controls

- Enhanced Monitoring at 60-second intervals
- PostgreSQL slow query logging
- CloudWatch database metrics
- Database lock wait logging
- CloudWatch Logs integration

#### Residual Risk

Detailed database workload analysis and historical
query performance diagnostics are limited.

#### Production Remediation

Evaluate CloudWatch Database Insights, database capacity,
performance diagnostics and associated operating costs.

---

### AEGIS-SEC-006 - Centralized Database Backup

- Checkov ID: CKV2_AWS_8
- Resource: aws_rds_cluster.main
- Classification: Backup and recovery gap
- Status: Approved temporary staging exception

#### Assessment

Aurora automated backups are enabled with one-day retention.
The current AWS Free Tier account rejected a seven-day
backup retention configuration.

No centralized AWS Backup plan is currently configured.

#### Existing Controls

- Native Aurora automated backups
- Point-in-time recovery availability
- Database deletion protection
- OpenTofu prevent_destroy lifecycle protection
- Final snapshot configuration

#### Residual Risk

The recovery window is limited to the configured retention
period. Centralized backup governance and independently
verified recovery remain outstanding.

#### Production Remediation

- Define recovery point and recovery time objectives.
- Configure an appropriate AWS Backup plan.
- Evaluate backup vault protection.
- Establish backup retention and lifecycle policies.
- Perform documented database recovery exercises.
- Validate restored application data.

## 5. Security Validation Evidence

Assessment conducted on 2026-12-28.

| Control | Result |
|---|---|
| Aurora storage encryption | Verified sse-rds |
| Database deletion protection | Enabled |
| Public database accessibility | Disabled |
| IAM database authentication | Enabled |
| Automated backups | Enabled |
| PostgreSQL CloudWatch export | Enabled |
| Slow query logging | Enabled |
| Enhanced Monitoring | Enabled |
| Monitoring interval | 60 seconds |
| Monitoring IAM trust validation | Zero findings |
| Aurora automatic pause | Verified at zero ACU |
| OpenTofu infrastructure drift | No changes |

## 6. Checkov Assessment Baseline

| Result | Count |
|---|---:|
| Passed | 315 |
| Failed | 6 |
| Skipped | 20 |

The baseline covers the scanned Terraform and Dockerfile
configurations before introducing new database exceptions.

## 7. Review Requirements

Review this register whenever:

- Database infrastructure changes.
- AWS account limitations change.
- Encryption requirements change.
- Backup retention requirements change.
- Security scanner policies change.
- Production deployment is planned.

Documenting a finding does not constitute remediation
or formal risk acceptance.


## 8. Temporary Staging Risk Acceptance

- Approved by project owner Ashish Kumar Singh
- Approval date: 2026-12-28
- Review and expiry date: 2027-01-28
- Scope: Aegis Cloud staging database resources only
- Region: ap-south-1
- Production authorization: None

### Approved Findings

| Reference | Checkov ID | Decision |
|---|---|---|
| AEGIS-SEC-001 | CKV_AWS_96 | Runtime encryption evidence accepted |
| AEGIS-SEC-002 | CKV_AWS_327 | Customer-managed encryption deferred |
| AEGIS-SEC-003 | CKV_AWS_158 | Default log encryption accepted |
| AEGIS-SEC-004 | CKV_AWS_338 | Seven-day retention accepted |
| AEGIS-SEC-005 | CKV_AWS_353 | Existing monitoring accepted temporarily |
| AEGIS-SEC-006 | CKV2_AWS_8 | Native backup controls accepted temporarily |

### Enforcement

- Preserve the original security scan findings.
- Reject findings outside the approved resource scope.
- Reject expired exceptions.
- Maintain automated Aurora runtime verification.
- Maintain automated local disaster recovery testing.
- Require independent approval before production deployment.
- Reassess exceptions after significant infrastructure changes.

### Additional Recovery Evidence

The isolated PostgreSQL recovery drill passed on 2026-12-28.

All six application tables were restored and compared.
Ledger integrity, authentication, row-level security and
duplicate transaction protection were verified.

See docs/disaster-recovery/recovery-drill.md for measurements.

Live Aurora restoration and centralized AWS Backup coverage
remain outstanding.

Risk acceptance does not constitute technical remediation.
