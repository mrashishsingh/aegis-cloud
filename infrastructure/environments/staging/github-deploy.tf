data "aws_iam_openid_connect_provider" "github_deploy" {
  url = "https://token.actions.githubusercontent.com"
}

resource "aws_iam_role" "github_deploy" {
  name                 = "aegis-staging-deploy-role"
  max_session_duration = 3600

  assume_role_policy = jsonencode({
    Version = "2012-10-17"

    Statement = [
      {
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

            "token.actions.githubusercontent.com:ref" = "refs/heads/main"

            "token.actions.githubusercontent.com:job_workflow_ref" = "mrashishsingh/aegis-cloud/.github/workflows/deploy-staging-reusable.yml@refs/heads/main"
          }
        }
      }
    ]
  })

  tags = {
    Name        = "aegis-staging-deploy-role"
    Project     = "Aegis-Cloud"
    Environment = "staging"
    ManagedBy   = "OpenTofu"
  }
}

resource "aws_iam_role_policy" "github_deploy_verify" {
  name = "aegis-staging-deployment-verification"
  role = aws_iam_role.github_deploy.id

  policy = jsonencode({
    Version = "2012-10-17"

    Statement = [
      {
        Sid    = "VerifyStagingImages"
        Effect = "Allow"

        Action = [
          "ecr:DescribeImages"
        ]

        Resource = values(module.ecr.repository_arns)
      },
      {
        Sid    = "VerifyStagingService"
        Effect = "Allow"

        Action = [
          "ecs:DescribeServices"
        ]

        Resource = aws_ecs_service.wallet.id
      }
    ]
  })
}

output "github_deploy_role_arn" {
  description = "GitHub Actions staging deployment role ARN"
  value       = aws_iam_role.github_deploy.arn
}
