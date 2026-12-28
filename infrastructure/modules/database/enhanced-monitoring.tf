data "aws_caller_identity" "monitoring" {}

data "aws_region" "monitoring" {}

data "aws_partition" "monitoring" {}

locals {
  monitoring_account   = data.aws_caller_identity.monitoring.account_id
  monitoring_region    = data.aws_region.monitoring.region
  monitoring_partition = data.aws_partition.monitoring.partition

  monitoring_instance_arn = "arn:${local.monitoring_partition}:rds:${local.monitoring_region}:${local.monitoring_account}:db:${var.instance_identifier}"
}

resource "aws_iam_role" "enhanced_monitoring" {
  name = "${var.cluster_identifier}-monitoring-role"

  description = "Enhanced monitoring for Aegis Aurora PostgreSQL"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"

    Statement = [
      {
        Sid    = "AllowRestrictedRDSMonitoring"
        Effect = "Allow"

        Principal = {
          Service = "monitoring.rds.amazonaws.com"
        }

        Action = "sts:AssumeRole"

        Condition = {
          StringEquals = {
            "aws:SourceAccount" = local.monitoring_account
          }

          ArnEquals = {
            "aws:SourceArn" = local.monitoring_instance_arn
          }
        }
      }
    ]
  })

  tags = merge(var.resource_tags, {
    Name = "${var.cluster_identifier}-monitoring-role"
  })
}

resource "aws_iam_role_policy_attachment" "enhanced_monitoring" {
  role = aws_iam_role.enhanced_monitoring.name

  policy_arn = "arn:${local.monitoring_partition}:iam::aws:policy/service-role/AmazonRDSEnhancedMonitoringRole"
}
