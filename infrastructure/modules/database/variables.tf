variable "cluster_identifier" {
  description = "Existing Aurora cluster identifier"
  type        = string
}

variable "instance_identifier" {
  description = "Existing Aurora instance identifier"
  type        = string
}

variable "engine_version" {
  description = "Aurora PostgreSQL engine version"
  type        = string
}

variable "subnet_group_name" {
  description = "Existing private database subnet group"
  type        = string
}

variable "security_group_ids" {
  description = "Database security group identifiers"
  type        = set(string)

  validation {
    condition     = length(var.security_group_ids) > 0
    error_message = "At least one database security group is required."
  }
}

variable "backup_retention_days" {
  description = "Automated backup retention period"
  type        = number
  default     = 1

  validation {
    condition = (
      var.backup_retention_days >= 1 &&
      var.backup_retention_days <= 35 &&
      floor(var.backup_retention_days) == var.backup_retention_days
    )

    error_message = "Backup retention must be between 1 and 35 days."
  }
}

variable "min_capacity" {
  description = "Minimum Aurora capacity units"
  type        = number
  default     = 0
}

variable "max_capacity" {
  description = "Maximum Aurora capacity units"
  type        = number
  default     = 1

  validation {
    condition = (
      var.max_capacity >= 0.5 &&
      var.max_capacity >= var.min_capacity
    )

    error_message = "Invalid maximum Aurora capacity."
  }
}

variable "auto_pause_seconds" {
  description = "Idle time before automatic pause"
  type        = number
  default     = 300

  validation {
    condition = (
      var.auto_pause_seconds >= 300 &&
      var.auto_pause_seconds <= 86400
    )

    error_message = "Auto-pause must be between 300 and 86400 seconds."
  }
}

variable "resource_tags" {
  description = "Existing database resource tags"
  type        = map(string)
}
