locals {
  name = "${var.project_name}-${var.environment}"
}

resource "aws_cloudwatch_log_group" "application" {
  # checkov:skip=CKV_AWS_158:Staging uses default CloudWatch AES-256-GCM encryption to avoid recurring customer-managed KMS key costs. Review before production.
  for_each = var.services

  name              = "/ecs/${local.name}/${each.value}"
  retention_in_days = var.retention_days

  tags = {
    Name        = "${local.name}-${each.value}-logs"
    Project     = var.project_name
    Environment = var.environment
    Service     = each.value
    ManagedBy   = "OpenTofu"
  }
}