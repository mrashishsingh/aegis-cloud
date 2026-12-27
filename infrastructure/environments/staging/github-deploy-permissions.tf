variable "deployment_enabled" {
  description = "Temporarily enable GitHub Actions ECS deployment permissions"
  type        = bool
  default     = false
}

locals {
  wallet_definition_pattern = "arn:aws:ecs:ap-south-1:${local.aegis_account}:task-definition/aegis-staging-wallet:*"
}

resource "aws_iam_role_policy" "github_deploy_write" {
  count = var.deployment_enabled ? 1 : 0

  name = "aegis-staging-ecs-deployment"
  role = aws_iam_role.github_deploy.id

  policy = jsonencode({
    Version = "2012-10-17"

    Statement = [
      {
        Sid    = "ReadTaskDefinition"
        Effect = "Allow"

        Action = [
          "ecs:DescribeTaskDefinition"
        ]

        Resource = "*"

        Condition = {
          StringEquals = {
            "aws:RequestedRegion" = "ap-south-1"
          }
        }
      },
      {
        Sid    = "RegisterWalletRevision"
        Effect = "Allow"

        Action = [
          "ecs:RegisterTaskDefinition"
        ]

        Resource = local.wallet_definition_pattern

        Condition = {
          StringEquals = {
            "aws:RequestedRegion" = "ap-south-1"
          }
        }
      },
      {
        Sid    = "ReadWalletTaskTags"
        Effect = "Allow"

        Action = [
          "ecs:ListTagsForResource"
        ]

        Resource = local.wallet_definition_pattern
      },
      {
        Sid    = "TagWalletDuringRegistration"
        Effect = "Allow"

        Action = [
          "ecs:TagResource"
        ]

        Resource = local.wallet_definition_pattern

        Condition = {
          StringEquals = {
            "ecs:CreateAction"    = "RegisterTaskDefinition"
            "aws:RequestedRegion" = "ap-south-1"
          }

          "ForAllValues:StringEquals" = {
            "aws:TagKeys" = [
              "Project",
              "Environment",
              "ManagedBy"
            ]
          }

          Null = {
            "aws:TagKeys" = "false"
          }
        }
      },
      {
        Sid    = "DeployWalletService"
        Effect = "Allow"

        Action = [
          "ecs:UpdateService"
        ]

        Resource = aws_ecs_service.wallet.id

        Condition = {
          ArnLike = {
            "ecs:task-definition" = local.wallet_definition_pattern
          }

          StringEquals = {
            "aws:RequestedRegion" = "ap-south-1"
          }

          StringEqualsIfExists = {
            "ecs:enable-execute-command" = "false"
          }
        }
      },
      {
        Sid    = "PassOnlyWalletTaskRoles"
        Effect = "Allow"

        Action = [
          "iam:PassRole"
        ]

        Resource = [
          module.ecs.execution_role_arn,
          module.ecs.task_role_arn
        ]

        Condition = {
          StringEquals = {
            "iam:PassedToService" = "ecs-tasks.amazonaws.com"
          }
        }
      }
    ]
  })
}

output "deployment_permissions_enabled" {
  description = "Whether GitHub Actions deployment permissions are enabled"
  value       = var.deployment_enabled
}
