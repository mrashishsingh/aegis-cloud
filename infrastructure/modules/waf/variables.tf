variable "project_name" {
  description = "Project name"
  type        = string
}

variable "environment" {
  description = "Deployment environment"
  type        = string
}

variable "rate_limit" {
  description = "Maximum requests per IP over five minutes"
  type        = number
  default     = 1000

  validation {
    condition = (
      var.rate_limit >= 10 &&
      var.rate_limit <= 2000000000 &&
      floor(var.rate_limit) == var.rate_limit
    )

    error_message = "Provide a valid integer WAF rate limit."
  }
}
