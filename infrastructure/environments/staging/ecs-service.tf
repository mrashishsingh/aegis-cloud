variable "app_enabled" {
  description = "Start or stop the staging application"
  type        = bool
  default     = false
}

resource "aws_ecs_service" "wallet" {
  # checkov:skip=CKV_AWS_333:Staging uses public IP for outbound container pulls and AWS API access. Dedicated security group blocks direct internet ingress. Application ingress is restricted to the internal ALB.
  name            = "aegis-staging-wallet-service"
  cluster         = module.ecs.cluster_arn
  task_definition = aws_ecs_task_definition.wallet[0].arn

  desired_count = var.app_enabled ? 1 : 0

  launch_type      = "FARGATE"
  platform_version = "LATEST"

  enable_execute_command = false

  deployment_minimum_healthy_percent = 0
  deployment_maximum_percent         = 100

  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  dynamic "load_balancer" {
    for_each = var.alb_enabled ? [1] : []

    content {
      target_group_arn = aws_lb_target_group.wallet[0].arn
      container_name   = "frontend"
      container_port   = 8080
    }
  }

  health_check_grace_period_seconds = var.alb_enabled ? 120 : null

  network_configuration {
    subnets = module.vpc.public_subnet_ids

    security_groups = [
      aws_security_group.ecs_task.id
    ]

    assign_public_ip = true
  }

  depends_on = [
    aws_lb_listener.internal,
    aws_vpc_security_group_egress_rule.alb_to_ecs,
    aws_vpc_security_group_ingress_rule.ecs_from_alb,
    aws_vpc_security_group_egress_rule.ecs_https,
    aws_vpc_security_group_egress_rule.ecs_database,
    aws_vpc_security_group_ingress_rule.database_from_ecs,
    module.monitoring,
    module.ecs
  ]

  tags = {
    Name        = "aegis-staging-wallet-service"
    Application = "Aegis-Cloud"
    Environment = "staging"
  }
}

output "ecs_service_name" {
  value = aws_ecs_service.wallet.name
}

output "application_enabled" {
  value = var.app_enabled
}
