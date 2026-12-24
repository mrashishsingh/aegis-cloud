module "security" {
  source = "../../modules/security"

  project_name = "aegis"
  environment  = "staging"

  vpc_id = module.vpc.vpc_id
}

output "security_group_ids" {
  description = "Application security groups"
  value       = module.security.security_group_ids
}