variable "alb_enabled" {
  description = "Enable the staging internal load balancer"
  type        = bool
  default     = false
}

resource "aws_security_group" "alb" {
  count = var.alb_enabled ? 1 : 0

  name        = "aegis-staging-alb-sg"
  description = "Security group for internal ALB"
  vpc_id      = module.vpc.vpc_id

  tags = {
    Name      = "aegis-staging-alb-sg"
    Component = "alb"
  }
}

resource "aws_vpc_security_group_egress_rule" "alb_to_ecs" {
  count = var.alb_enabled ? 1 : 0

  security_group_id = aws_security_group.alb[0].id

  referenced_security_group_id = aws_security_group.ecs_task.id

  description = "Allow ALB to reach Nginx on ECS"
  ip_protocol = "tcp"
  from_port   = 8080
  to_port     = 8080
}

resource "aws_vpc_security_group_ingress_rule" "ecs_from_alb" {
  count = var.alb_enabled ? 1 : 0

  security_group_id = aws_security_group.ecs_task.id

  referenced_security_group_id = aws_security_group.alb[0].id

  description = "Allow Nginx traffic from internal ALB"
  ip_protocol = "tcp"
  from_port   = 8080
  to_port     = 8080
}

resource "aws_lb" "internal" {
  #checkov:skip=CKV2_AWS_20:Staging internal ALB receives HTTP from CloudFront VPC origin. Viewer HTTPS is enforced at CloudFront. Require origin TLS before production.
  count = var.alb_enabled ? 1 : 0

  name               = "aegis-staging-alb"
  internal           = true
  load_balancer_type = "application"

  security_groups = [
    aws_security_group.alb[0].id
  ]

  subnets = module.vpc.private_subnet_ids

  enable_deletion_protection = false
  drop_invalid_header_fields = true
  enable_http2               = true

  idle_timeout = 60

  tags = {
    Name      = "aegis-staging-alb"
    Component = "alb"
  }
}

resource "aws_lb_target_group" "wallet" {
  #checkov:skip=CKV_AWS_378:Staging HTTP target traffic is restricted to the ALB and ECS security groups on port 8080. Synthetic data only. Require target TLS before production.
  count = var.alb_enabled ? 1 : 0

  name        = "aegis-staging-wallet-tg"
  port        = 8080
  protocol    = "HTTP"
  target_type = "ip"
  vpc_id      = module.vpc.vpc_id

  deregistration_delay = 30

  health_check {
    enabled             = true
    path                = "/api/live"
    protocol            = "HTTP"
    port                = "traffic-port"
    matcher             = "200"
    interval            = 30
    timeout             = 5
    healthy_threshold   = 2
    unhealthy_threshold = 3
  }

  tags = {
    Name = "aegis-staging-wallet-tg"
  }
}

resource "aws_lb_listener" "internal" {
  #checkov:skip=CKV_AWS_103:Staging private HTTP listener accepts CloudFront origin traffic through restricted security group rules. Require TLS 1.2 or higher before production.
  count = var.alb_enabled ? 1 : 0

  load_balancer_arn = aws_lb.internal[0].arn
  port              = 80
  protocol          = "HTTP"

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.wallet[0].arn
  }
}

output "internal_alb_dns" {
  value = one(aws_lb.internal[*].dns_name)
}

output "internal_alb_arn" {
  value = one(aws_lb.internal[*].arn)
}

output "wallet_target_group_arn" {
  value = one(aws_lb_target_group.wallet[*].arn)
}
