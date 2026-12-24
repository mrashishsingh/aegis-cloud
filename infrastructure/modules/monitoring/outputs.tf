output "log_group_names" {
  description = "CloudWatch log group names"

  value = {
    for name, group in aws_cloudwatch_log_group.application :
    name => group.name
  }
}

output "log_group_arns" {
  description = "CloudWatch log group ARNs"

  value = {
    for name, group in aws_cloudwatch_log_group.application :
    name => group.arn
  }
}