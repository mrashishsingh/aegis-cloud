locals {
  name = "${var.project_name}-${var.environment}"
}

resource "aws_ecs_cluster" "main" {
  # checkov:skip=CKV_AWS_65:Staging uses standard ECS CloudWatch metrics to control costs. Container Insights is enabled for all other environments.
  name = "${local.name}-cluster"

  setting {
    name  = "containerInsights"
    value = var.environment == "staging" ? "disabled" : "enabled"
  }

  tags = {
    Name        = "${local.name}-cluster"
    Project     = var.project_name
    Environment = var.environment
    ManagedBy   = "OpenTofu"
  }
}

resource "aws_ecs_cluster_capacity_providers" "main" {
  cluster_name = aws_ecs_cluster.main.name

  capacity_providers = ["FARGATE"]

  default_capacity_provider_strategy {
    capacity_provider = "FARGATE"
    weight            = 1
  }
}