resource "aws_iam_role" "github_database_audit" {
  name                 = "aegis-staging-db-audit-role"
  description          = "Read-only Aurora security verification through GitHub Actions"
  max_session_duration = 3600

  assume_role_policy = jsonencode({
    Version = "2012-10-17"

    Statement = [
      {
        Sid    = "AllowTrustedDatabaseAuditWorkflow"
        Effect = "Allow"

        Principal = {
          Federated = data.aws_iam_openid_connect_provider.github_deploy.arn
        }

        Action = "sts:AssumeRoleWithWebIdentity"

        Condition = {
          StringEquals = {
            "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"

            "token.actions.githubusercontent.com:sub" = "repo:mrashishsingh@144147604/aegis-cloud@1505454052:ref:refs/heads/main"

            "token.actions.githubusercontent.com:repository_id" = "1505454052"

            "token.actions.githubusercontent.com:repository_owner_id" = "144147604"

            "token.actions.githubusercontent.com:ref" = "refs/heads/main"

            "token.actions.githubusercontent.com:job_workflow_ref" = "mrashishsingh/aegis-cloud/.github/workflows/database-audit-reusable.yml@refs/heads/main"
          }
        }
      }
    ]
  })

  tags = {
    Name        = "aegis-staging-db-audit-role"
    Project     = "Aegis-Cloud"
    Environment = "staging"
    Component   = "database-audit"
    ManagedBy   = "OpenTofu"
  }
}

resource "aws_iam_role_policy" "github_database_audit" {
  name = "aegis-staging-database-security-verification"
  role = aws_iam_role.github_database_audit.id

  policy = jsonencode({
    Version = "2012-10-17"

    Statement = [
      {
        Sid    = "DescribeStagingAuroraCluster"
        Effect = "Allow"

        Action = [
          "rds:DescribeDBClusters"
        ]

        Resource = module.database.cluster_arn

        Condition = {
          StringEquals = {
            "aws:RequestedRegion" = "ap-south-1"
          }
        }
      },
      {
        Sid    = "DescribeStagingAuroraInstance"
        Effect = "Allow"

        Action = [
          "rds:DescribeDBInstances"
        ]

        Resource = module.database.instance_arn

        Condition = {
          StringEquals = {
            "aws:RequestedRegion" = "ap-south-1"
          }
        }
      },
      {
        Sid    = "DescribeStagingAuroraSnapshots"
        Effect = "Allow"

        Action = [
          "rds:DescribeDBClusterSnapshots"
        ]

        Resource = [
          module.database.cluster_arn,
          "arn:aws:rds:ap-south-1:532132110410:cluster-snapshot:rds:aegis-staging-aurora-*"
        ]

        Condition = {
          StringEquals = {
            "aws:RequestedRegion" = "ap-south-1"
          }
        }
      }
    ]
  })
}

output "github_database_audit_role_arn" {
  description = "GitHub Actions read-only database audit role ARN"
  value       = aws_iam_role.github_database_audit.arn
}
