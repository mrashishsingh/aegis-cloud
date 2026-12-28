# Adopt the existing Aurora PostgreSQL cluster.

import {
  to = module.database.aws_rds_cluster.main
  id = "aegis-staging-aurora"
}

# Adopt the existing Aurora Serverless v2 instance.

import {
  to = module.database.aws_rds_cluster_instance.main
  id = "aegis-staging-aurora-instance-1"
}
