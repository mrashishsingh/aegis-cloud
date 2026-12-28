locals {
  name = "${var.project_name}-${var.environment}"

  security_groups = {
    backend  = "Security group for Express API"
    database = "Security group for PostgreSQL"
  }

  connections = {
    backend_to_database = {
      source      = "backend"
      destination = "database"
      port        = 5432
      description = "Allow backend to access PostgreSQL"
    }
  }
}

# Database and administrative access security groups
resource "aws_security_group" "this" {
  # Staging database SG attachment verified through AWS RDS and EC2.
  # Aurora is now managed through OpenTofu.
  # Backend SG was referenced by CloudShell VPC creation on 2026-12-23.
  # No active backend ENI was observed on 2026-12-28.
  # Administrative access dependency remains under review.
  # checkov:skip=CKV2_AWS_5:Existing staging exception. Aurora attachment verified independently. CloudShell administrative SG retained pending dependency review. Reassess before production.
  for_each = local.security_groups

  name        = "${local.name}-${each.key}-sg"
  description = each.value
  vpc_id      = var.vpc_id

  tags = {
    Name        = "${local.name}-${each.key}-sg"
    Component   = each.key
    Environment = var.environment
  }
}

# Incoming traffic rules
resource "aws_vpc_security_group_ingress_rule" "allowed" {
  for_each = local.connections

  security_group_id = aws_security_group.this[each.value.destination].id

  referenced_security_group_id = aws_security_group.this[each.value.source].id

  ip_protocol = "tcp"
  from_port   = each.value.port
  to_port     = each.value.port
  description = each.value.description

  tags = {
    Name = "${local.name}-${each.key}-ingress"
  }
}

# Outgoing traffic rules
resource "aws_vpc_security_group_egress_rule" "allowed" {
  for_each = local.connections

  security_group_id = aws_security_group.this[each.value.source].id

  referenced_security_group_id = aws_security_group.this[each.value.destination].id

  ip_protocol = "tcp"
  from_port   = each.value.port
  to_port     = each.value.port
  description = each.value.description

  tags = {
    Name = "${local.name}-${each.key}-egress"
  }
}
