module "database" {
  source = "../../modules/database"

  cluster_identifier  = "aegis-staging-aurora"
  instance_identifier = "aegis-staging-aurora-instance-1"

  engine_version = "17.9"

  subnet_group_name = aws_db_subnet_group.aurora.name

  security_group_ids = [
    module.security.database_sg_id
  ]

  # Preserve the current AWS Free Tier retention period.
  backup_retention_days = 1

  min_capacity       = 0
  max_capacity       = 1
  auto_pause_seconds = 300

  # Database ownership managed through OpenTofu.
  resource_tags = {
    Application = "aegis-wallet"
    Component   = "database"
    ManagedBy   = "OpenTofu"
  }
}
