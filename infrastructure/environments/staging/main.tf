module "ecr" {
  source = "../../modules/ecr"

  project_name = "aegis"
  environment  = "staging"

  repositories = [
    "frontend",
    "backend"
  ]

  image_retention_count = 3
}