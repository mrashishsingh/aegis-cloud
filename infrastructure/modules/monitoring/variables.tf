variable "project_name" {
  description = "Project name"
  type        = string
}

variable "environment" {
  description = "Deployment environment"
  type        = string
}

variable "services" {
  description = "Application services requiring logs"
  type        = set(string)
}

variable "retention_days" {
  description = "CloudWatch log retention period"
  type        = number
  default     = 7

  validation {
    condition = contains(
      [1, 3, 5, 7, 14, 30, 60, 90, 180, 365],
      var.retention_days
    )

    error_message = "Provide a supported retention period."
  }
}