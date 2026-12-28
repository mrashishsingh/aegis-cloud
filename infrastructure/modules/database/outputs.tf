output "cluster_id" {
  description = "Aurora cluster identifier"
  value       = aws_rds_cluster.main.id
}

output "cluster_arn" {
  description = "Aurora cluster ARN"
  value       = aws_rds_cluster.main.arn
}

output "instance_id" {
  description = "Aurora instance identifier"
  value       = aws_rds_cluster_instance.main.id
}

output "instance_arn" {
  description = "Aurora instance ARN"
  value       = aws_rds_cluster_instance.main.arn
}

output "endpoint" {
  description = "Aurora PostgreSQL writer endpoint"
  value       = aws_rds_cluster.main.endpoint
  sensitive   = true
}

output "reader_endpoint" {
  description = "Aurora PostgreSQL reader endpoint"
  value       = aws_rds_cluster.main.reader_endpoint
  sensitive   = true
}

output "port" {
  description = "Database connection port"
  value       = aws_rds_cluster.main.port
}
