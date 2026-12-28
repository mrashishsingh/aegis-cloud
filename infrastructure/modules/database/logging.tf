resource "aws_cloudwatch_log_group" "postgresql" {
  name = "/aws/rds/cluster/${var.cluster_identifier}/postgresql"

  retention_in_days = 7

  tags = merge(var.resource_tags, {
    Name = "${var.cluster_identifier}-postgresql-logs"
  })
}
