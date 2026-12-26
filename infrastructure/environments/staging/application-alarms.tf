locals {
  ecs_alarm_dimensions = {
    ClusterName = module.ecs.cluster_name
    ServiceName = aws_ecs_service.wallet.name
  }

  application_alarms = {
    ecs-high-cpu = {
      namespace           = "AWS/ECS"
      metric_name         = "CPUUtilization"
      statistic           = "Average"
      period              = 60
      evaluation_periods  = 5
      threshold           = 80
      comparison_operator = "GreaterThanThreshold"
      dimensions          = local.ecs_alarm_dimensions
      description         = "ECS CPU exceeds 80 percent for five minutes"
    }

    ecs-high-memory = {
      namespace           = "AWS/ECS"
      metric_name         = "MemoryUtilization"
      statistic           = "Average"
      period              = 60
      evaluation_periods  = 5
      threshold           = 80
      comparison_operator = "GreaterThanThreshold"
      dimensions          = local.ecs_alarm_dimensions
      description         = "ECS memory exceeds 80 percent for five minutes"
    }

    aurora-high-capacity = {
      namespace           = "AWS/RDS"
      metric_name         = "ServerlessDatabaseCapacity"
      statistic           = "Average"
      period              = 60
      evaluation_periods  = 10
      threshold           = 1
      comparison_operator = "GreaterThanOrEqualToThreshold"

      dimensions = {
        DBInstanceIdentifier = "aegis-staging-aurora-instance-1"
      }

      description = "Aurora remains at the configured 1 ACU maximum for ten minutes"
    }
  }
}
