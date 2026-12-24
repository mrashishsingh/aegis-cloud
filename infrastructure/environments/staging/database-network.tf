resource "aws_db_subnet_group" "aurora" {
  name        = "aegis-staging-aurora-subnets"
  description = "Private subnets for Aegis Aurora PostgreSQL"

  subnet_ids = module.vpc.private_subnet_ids

  tags = {
    Name = "aegis-staging-aurora-subnets"
  }
}

output "database_subnet_group_name" {
  description = "Aurora database subnet group name"
  value       = aws_db_subnet_group.aurora.name
}

output "database_security_group_id" {
  description = "PostgreSQL security group ID"
  value       = module.security.database_sg_id
}
