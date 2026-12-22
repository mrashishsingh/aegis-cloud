output "ecr_repository_urls" {
  description = "Docker image repository URLs"
  value       = module.ecr.repository_urls
}

output "ecr_repository_arns" {
  description = "Repository ARNs for IAM permissions"
  value       = module.ecr.repository_arns
}