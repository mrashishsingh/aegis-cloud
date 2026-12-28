resource "aws_rds_cluster" "main" {
  cluster_identifier = var.cluster_identifier

  db_cluster_parameter_group_name = aws_rds_cluster_parameter_group.postgresql.name

  engine         = "aurora-postgresql"
  engine_mode    = "provisioned"
  engine_version = var.engine_version
  port           = 5432

  db_subnet_group_name   = var.subnet_group_name
  vpc_security_group_ids = var.security_group_ids

  backup_retention_period = var.backup_retention_days

  deletion_protection   = true
  copy_tags_to_snapshot = true

  iam_database_authentication_enabled = true

  enabled_cloudwatch_logs_exports = [
    "postgresql"
  ]

  depends_on = [
    aws_cloudwatch_log_group.postgresql
  ]

  skip_final_snapshot       = false
  final_snapshot_identifier = "${var.cluster_identifier}-final"

  enable_global_write_forwarding = false
  enable_local_write_forwarding  = false

  # Preserve existing AWS-owned encryption during adoption.
  # Verify StorageEncryptionType independently through the RDS API.

  serverlessv2_scaling_configuration {
    min_capacity = var.min_capacity
    max_capacity = var.max_capacity

    seconds_until_auto_pause = (
      var.min_capacity == 0 ? var.auto_pause_seconds : null
    )
  }

  lifecycle {
    prevent_destroy = true
  }

  tags = var.resource_tags
}

resource "aws_rds_cluster_instance" "main" {
  identifier         = var.instance_identifier
  cluster_identifier = aws_rds_cluster.main.id

  instance_class = "db.serverless"
  promotion_tier = 1
  engine         = aws_rds_cluster.main.engine
  engine_version = var.engine_version

  db_subnet_group_name = var.subnet_group_name

  publicly_accessible        = false
  auto_minor_version_upgrade = true

  performance_insights_enabled = false
  monitoring_interval          = 60
  monitoring_role_arn          = aws_iam_role.enhanced_monitoring.arn

  depends_on = [
    aws_iam_role_policy_attachment.enhanced_monitoring
  ]

  lifecycle {
    prevent_destroy = true
  }

  tags = var.resource_tags
}
