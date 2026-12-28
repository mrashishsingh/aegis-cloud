resource "aws_rds_cluster_parameter_group" "postgresql" {
  name        = "${var.cluster_identifier}-parameters"
  family      = "aurora-postgresql17"
  description = "Aegis Aurora PostgreSQL logging and monitoring"

  # Avoid logging every SQL statement.
  parameter {
    name         = "log_statement"
    value        = "none"
    apply_method = "immediate"
  }

  # Log queries taking at least one second.
  parameter {
    name         = "log_min_duration_statement"
    value        = "1000"
    apply_method = "immediate"
  }

  # Prevent bind parameter values in statement logs.
  parameter {
    name         = "log_parameter_max_length"
    value        = "0"
    apply_method = "immediate"
  }

  # Prevent bind parameter values in error logs.
  parameter {
    name         = "log_parameter_max_length_on_error"
    value        = "0"
    apply_method = "immediate"
  }

  # Record prolonged database lock waits.
  parameter {
    name         = "log_lock_waits"
    value        = "1"
    apply_method = "immediate"
  }

  tags = merge(var.resource_tags, {
    Name = "${var.cluster_identifier}-parameters"
  })
}
