module "monitoring" {
  source = "../../modules/monitoring"

  project_name = "aegis"
  environment  = "staging"

  services = [
    "frontend",
    "backend"
  ]

  retention_days = 365
}

output "cloudwatch_log_groups" {
  description = "Application log groups"
  value       = module.monitoring.log_group_names
}