variable "monitoring_enabled" {
  description = "Enable CloudWatch alarms and SNS notifications"
  type        = bool
  default     = false
}

variable "alert_email" {
  description = "Email address for operational alerts"
  type        = string
  sensitive   = true
  default     = null
}

module "alerting" {
  count = var.monitoring_enabled ? 1 : 0

  source = "../../modules/alerting"

  project_name = "aegis"
  environment  = "staging"

  alert_email = var.alert_email

  alarms = merge(
    local.application_alarms,
    local.alb_alarms
  )
}

output "monitoring_enabled" {
  description = "Monitoring deployment status"
  value       = var.monitoring_enabled
}

output "alert_topic_arn" {
  description = "SNS operational notification topic"
  value       = one(module.alerting[*].topic_arn)
}

output "cloudwatch_alarm_names" {
  description = "Configured CloudWatch alarms"
  value       = one(module.alerting[*].alarm_names)
}
