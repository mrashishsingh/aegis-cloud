# Retrieve the existing GitHub Actions IAM role
data "aws_iam_role" "github_actions" {
  name = "aegis-github-actions-role"
}

# Restricted permissions for publishing Docker images
resource "aws_iam_role_policy" "github_ecr_push" {
  name = "aegis-staging-ecr-push"
  role = data.aws_iam_role.github_actions.name

  policy = jsonencode({
    Version = "2012-10-17"

    Statement = [
      {
        Sid    = "ECRAuthentication"
        Effect = "Allow"

        Action = [
          "ecr:GetAuthorizationToken"
        ]

        Resource = "*"

        Condition = {
          StringEquals = {
            "aws:RequestedRegion" = "ap-south-1"
          }
        }
      },
      {
        Sid    = "PushStagingImages"
        Effect = "Allow"

        Action = [
          "ecr:BatchCheckLayerAvailability",
          "ecr:InitiateLayerUpload",
          "ecr:UploadLayerPart",
          "ecr:CompleteLayerUpload",
          "ecr:PutImage",
          "ecr:BatchGetImage"
        ]

        Resource = values(module.ecr.repository_arns)
      }
    ]
  })
}