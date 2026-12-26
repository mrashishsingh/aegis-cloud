resource "aws_cloudwatch_metric_alarm" "this" {
  for_each = var.alarms

  alarm_name        = "${local.name}-${each.key}"
  alarm_description = each.value.description

  namespace   = each.value.namespace
  metric_name = each.value.metric_name
  statistic   = each.value.statistic

  period              = each.value.period
  evaluation_periods  = each.value.evaluation_periods
  datapoints_to_alarm = each.value.evaluation_periods

  threshold           = each.value.threshold
  comparison_operator = each.value.comparison_operator

  dimensions = each.value.dimensions

  treat_missing_data = "notBreaching"

  actions_enabled = true

  alarm_actions = [
    aws_sns_topic.alerts.arn
  ]

  ok_actions = [
    aws_sns_topic.alerts.arn
  ]

  depends_on = [
    aws_sns_topic_policy.alerts
  ]

  tags = {
    Name        = "${local.name}-${each.key}"
    Project     = var.project_name
    Environment = var.environment
    ManagedBy   = "OpenTofu"
  }
}

output "alarm_names" {
  description = "Configured CloudWatch alarm names"

  value = {
    for name, alarm in aws_cloudwatch_metric_alarm.this :
    name => alarm.alarm_name
  }
}
