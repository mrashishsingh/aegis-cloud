variable "project_name" {
  description = "Project name"
  type        = string
}

variable "environment" {
  description = "Deployment environment"
  type        = string
}

variable "repository_arns" {
  description = "Allowed ECR repository ARNs"
  type        = map(string)
}

variable "aws_region" {
  description = "AWS deployment region"
  type        = string
}