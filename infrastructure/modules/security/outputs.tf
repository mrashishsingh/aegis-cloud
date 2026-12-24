output "backend_sg_id" {
  description = "Backend security group ID"
  value       = aws_security_group.this["backend"].id
}

output "database_sg_id" {
  description = "PostgreSQL security group ID"
  value       = aws_security_group.this["database"].id
}

output "security_group_ids" {
  description = "Application security group IDs"

  value = {
    for name, sg in aws_security_group.this :
    name => sg.id
  }
}
