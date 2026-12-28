"use strict";

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");

const account = "532132110410";
const region = "ap-south-1";
const clusterId = "aegis-staging-aurora";
const instanceId = "aegis-staging-aurora-instance-1";

function aws(args) {
  return JSON.parse(
    execFileSync(
      "aws",
      [
        ...args,
        "--region", region,
        "--output", "json",
        "--no-cli-pager",
      ],
      {
        encoding: "utf8",
        timeout: 60000,
        windowsHide: true,
        maxBuffer: 4 * 1024 * 1024,
      },
    ),
  );
}

function check(condition, message) {
  assert.ok(condition, message);
  console.log("PASS:", message);
}

function main() {
  console.log("\nAEGIS CLOUD DATABASE SECURITY");
  console.log("--------------------------------");

  const identity = aws([
    "sts",
    "get-caller-identity",
  ]);

  check(
    identity.Account === account,
    "Expected AWS account",
  );

  const result = aws([
    "rds",
    "describe-db-clusters",
    "--db-cluster-identifier", clusterId,
  ]);

  assert.equal(result.DBClusters.length, 1);

  const cluster = result.DBClusters[0];

  check(
    cluster.DBClusterIdentifier === clusterId,
    "Expected Aurora cluster",
  );

  check(
    cluster.Engine === "aurora-postgresql",
    "Aurora PostgreSQL engine",
  );

  check(
    cluster.StorageEncryptionType === "sse-rds" ||
    (
      cluster.StorageEncryptionType === "sse-kms" &&
      cluster.StorageEncrypted === true &&
      Boolean(cluster.KmsKeyId)
    ),
    "Database storage encrypted",
  );

  console.log(
    "Encryption type:",
    cluster.StorageEncryptionType,
  );

  check(
    cluster.DeletionProtection === true,
    "Deletion protection enabled",
  );

  check(
    cluster.IAMDatabaseAuthenticationEnabled === true,
    "IAM database authentication enabled",
  );

  check(
    cluster.BackupRetentionPeriod >= 1,
    "Automated backup retention enabled",
  );

  check(
    cluster.CopyTagsToSnapshot === true,
    "Snapshot tag propagation enabled",
  );

  check(
    cluster.EnabledCloudwatchLogsExports
      ?.includes("postgresql"),
    "PostgreSQL log export enabled",
  );

  const scaling =
    cluster.ServerlessV2ScalingConfiguration;

  check(
    scaling?.MinCapacity === 0 &&
    scaling?.MaxCapacity === 1 &&
    scaling?.SecondsUntilAutoPause === 300,
    "Serverless staging limits preserved",
  );

  const instances = aws([
    "rds",
    "describe-db-instances",
    "--db-instance-identifier", instanceId,
  ]);

  assert.equal(instances.DBInstances.length, 1);

  const instance = instances.DBInstances[0];

  check(
    instance.DBInstanceIdentifier === instanceId &&
    instance.DBClusterIdentifier === clusterId,
    "Expected database instance",
  );

  check(
    instance.PubliclyAccessible === false,
    "Public database access disabled",
  );

  check(
    instance.DBInstanceClass === "db.serverless",
    "Serverless database instance",
  );

  check(
    instance.MonitoringInterval === 60 &&
    instance.MonitoringRoleArn ===
      `arn:aws:iam::${account}:role/${clusterId}-monitoring-role`,
    "Enhanced Monitoring configured",
  );

  const snapshots = aws([
    "rds",
    "describe-db-cluster-snapshots",
    "--db-cluster-identifier", clusterId,
    "--snapshot-type", "automated",
  ]);

  const available = snapshots.DBClusterSnapshots
    .filter(snapshot => snapshot.Status === "available");

  check(
    available.length > 0,
    "Available automated snapshot exists",
  );

  for (const snapshot of available) {
    check(
      snapshot.StorageEncryptionType === "sse-rds" ||
      (
        snapshot.StorageEncryptionType === "sse-kms" &&
        snapshot.StorageEncrypted === true &&
        Boolean(snapshot.KmsKeyId)
      ),
      "Automated snapshot encrypted",
    );
  }

  console.log(
    "Verified automated snapshots:",
    available.length,
  );

  console.log("\nSUCCESS: Database security checks passed");
}

try {
  main();
} catch (error) {
  console.error("FAILED:", error.message);
  process.exitCode = 1;
}
