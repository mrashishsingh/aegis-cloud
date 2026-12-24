variable "project_name" {
  description = "Project name"
  type        = string
}

variable "environment" {
  description = "Deployment environment"
  type        = string
}

variable "vpc_cidr" {
  description = "VPC CIDR block"
  type        = string
}

variable "public_subnets" {
  description = "Public subnet CIDR blocks"
  type        = list(string)

  validation {
    condition     = length(var.public_subnets) == 2
    error_message = "Provide two public subnets."
  }
}

variable "private_subnets" {
  description = "Private subnet CIDR blocks"
  type        = list(string)

  validation {
    condition     = length(var.private_subnets) >= 2 && length(var.private_subnets) <= 3
    error_message = "Provide two or three private subnets."
  }
}

variable "availability_zones" {
  description = "Explicitly selected availability zones"
  type        = list(string)

  validation {
    condition = (
      length(var.availability_zones) >= 2 &&
      length(distinct(var.availability_zones)) == length(var.availability_zones)
    )

    error_message = "Provide at least two distinct availability zones."
  }
}
