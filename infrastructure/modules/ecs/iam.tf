data "aws_caller_identity" "current" {}

locals {
  account_id = data.aws_caller_identity.current.account_id

  ecs_trust_policy = jsonencode({
    Version = "2012-10-17"

    Statement = [
      {
        Effect = "Allow"

        Principal = {
          Service = "ecs-tasks.amazonaws.com"
        }

        Action = "sts:AssumeRole"

        Condition = {
          StringEquals = {
            "aws:SourceAccount" = local.account_id
          }

          ArnLike = {
            "aws:SourceArn" = "arn:aws:ecs:${var.aws_region}:${local.account_id}:*"
          }
        }
      }
    ]
  })
}

# ECS execution role
resource "aws_iam_role" "execution" {
  name               = "${local.name}-ecs-execution-role"
  assume_role_policy = local.ecs_trust_policy

  tags = {
    Name = "${local.name}-ecs-execution-role"
  }
}

# Restricted ECR and CloudWatch permissions
resource "aws_iam_role_policy" "execution" {
  name = "${local.name}-ecs-execution-policy"
  role = aws_iam_role.execution.id

  policy = jsonencode({
    Version = "2012-10-17"

    Statement = [
      {
        Sid      = "ECRAuthentication"
        Effect   = "Allow"
        Action   = ["ecr:GetAuthorizationToken"]
        Resource = "*"

        Condition = {
          StringEquals = {
            "aws:RequestedRegion" = var.aws_region
          }
        }
      },
      {
        Sid    = "PullApplicationImages"
        Effect = "Allow"

        Action = [
          "ecr:BatchCheckLayerAvailability",
          "ecr:GetDownloadUrlForLayer",
          "ecr:BatchGetImage"
        ]

        Resource = values(var.repository_arns)
      },
      {
        Sid    = "WriteApplicationLogs"
        Effect = "Allow"

        Action = [
          "logs:CreateLogStream",
          "logs:PutLogEvents"
        ]

        Resource = "arn:aws:logs:${var.aws_region}:${local.account_id}:log-group:/ecs/${local.name}/*:log-stream:*"
      }
    ]
  })
}

# Application task role
resource "aws_iam_role" "task" {
  name               = "${local.name}-ecs-task-role"
  assume_role_policy = local.ecs_trust_policy

  tags = {
    Name = "${local.name}-ecs-task-role"
  }
}