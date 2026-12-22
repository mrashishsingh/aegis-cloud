variable "project_name" {
  description = "Project name"
  type        = string
}

variable "environment" {
  description = "Deployment environment"
  type        = string
}

variable "repositories" {
  description = "Container repositories"
  type        = set(string)
}

variable "image_retention_count" {
  description = "Maximum number of CI images to retain"
  type        = number
  default     = 3
}