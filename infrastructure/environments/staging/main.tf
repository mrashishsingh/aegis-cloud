locals {
  staging_release_manifest = jsondecode(
    file("${path.root}/../../../releases/staging.json")
  )
}

module "ecr" {
  source = "../../modules/ecr"

  project_name = "aegis"
  environment  = "staging"

  repositories = [
    "frontend",
    "backend"
  ]

  image_retention_count = 3

  protected_release_tags = {
    baseline  = local.staging_release_manifest.releases.baseline.tag
    candidate = local.staging_release_manifest.releases.candidate.tag
  }
}