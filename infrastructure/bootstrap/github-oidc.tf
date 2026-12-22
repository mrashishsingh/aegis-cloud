resource "aws_iam_openid_connect_provider" "github" {
  url = "https://token.actions.githubusercontent.com"

  client_id_list = [
    "sts.amazonaws.com"
  ]

  tags = {
    Name = "aegis-github-oidc"
  }
}

resource "aws_iam_role" "github_actions" {
  name                 = "aegis-github-actions-role"
  max_session_duration = 3600

  assume_role_policy = jsonencode({
    Version = "2012-10-17"

    Statement = [
      {
        Effect = "Allow"

        Principal = {
          Federated = aws_iam_openid_connect_provider.github.arn
        }

        Action = "sts:AssumeRoleWithWebIdentity"

        Condition = {
          StringEquals = {
            "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
            "token.actions.githubusercontent.com:sub" = "repo:mrashishsingh@144147604/aegis-cloud@1505454052:ref:refs/heads/main"
          }
        }
      }
    ]
  })

  tags = {
    Name = "aegis-github-actions-role"
  }
}

output "github_actions_role_arn" {
  description = "IAM role for GitHub Actions"
  value       = aws_iam_role.github_actions.arn
}
