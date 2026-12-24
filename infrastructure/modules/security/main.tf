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
  # checkov:skip=CKV2_AWS_5:Staging backend SG is assigned to the CloudShell VPC environment and database SG is attached to Aurora provisioned outside OpenTofu. Both assignments verified against AWS on 2026-12-24. Revalidate before production reuse.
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