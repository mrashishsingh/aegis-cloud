variable "alarms" {
  description = "CloudWatch metric alarm definitions"

  type = map(object({
    namespace           = string
    metric_name         = string
    statistic           = string
    period              = number
    evaluation_periods  = number
    threshold           = number
    comparison_operator = string
    dimensions          = map(string)
    description         = string
  }))

  default = {}
}
