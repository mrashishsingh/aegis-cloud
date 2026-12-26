locals {
  alb_alarms = var.alb_enabled ? {
    alb-unhealthy-targets = {
      namespace           = "AWS/ApplicationELB"
      metric_name         = "UnHealthyHostCount"
      statistic           = "Minimum"
      period              = 60
      evaluation_periods  = 2
      threshold           = 1
      comparison_operator = "GreaterThanOrEqualToThreshold"

      dimensions = {
        LoadBalancer = aws_lb.internal[0].arn_suffix
        TargetGroup  = aws_lb_target_group.wallet[0].arn_suffix
      }

      description = "ALB targets unhealthy for two consecutive minutes"
    }

    backend-http-5xx = {
      namespace           = "AWS/ApplicationELB"
      metric_name         = "HTTPCode_Target_5XX_Count"
      statistic           = "Sum"
      period              = 300
      evaluation_periods  = 1
      threshold           = 5
      comparison_operator = "GreaterThanOrEqualToThreshold"

      dimensions = {
        LoadBalancer = aws_lb.internal[0].arn_suffix
        TargetGroup  = aws_lb_target_group.wallet[0].arn_suffix
      }

      description = "Five or more target HTTP 5XX errors in five minutes"
    }

    alb-http-5xx = {
      namespace           = "AWS/ApplicationELB"
      metric_name         = "HTTPCode_ELB_5XX_Count"
      statistic           = "Sum"
      period              = 300
      evaluation_periods  = 1
      threshold           = 5
      comparison_operator = "GreaterThanOrEqualToThreshold"

      dimensions = {
        LoadBalancer = aws_lb.internal[0].arn_suffix
      }

      description = "Five or more ALB HTTP 5XX errors in five minutes"
    }
  } : {}
}
