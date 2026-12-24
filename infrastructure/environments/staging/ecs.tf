module "ecs" {
  source = "../../modules/ecs"

  project_name = "aegis"
  environment  = "staging"
  aws_region   = "ap-south-1"

  repository_arns = module.ecr.repository_arns
}

output "ecs_cluster_name" {
  value = module.ecs.cluster_name
}

output "ecs_cluster_arn" {
  value = module.ecs.cluster_arn
}

output "ecs_execution_role_arn" {
  value = module.ecs.execution_role_arn
}

output "ecs_task_role_arn" {
  value = module.ecs.task_role_arn
}