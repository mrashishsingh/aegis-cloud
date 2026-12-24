locals {
  parameter_path = "/${var.project_name}/${var.environment}"

  parameter_names = [
    "db-password",
    "jwt-secret",
    "redis-password"
  ]

  parameter_arns = {
    for name in local.parameter_names :
    name => "arn:aws:ssm:${var.aws_region}:${local.account_id}:parameter${local.parameter_path}/${name}"
  }
}

resource "aws_iam_role_policy" "parameter_access" {
  name = "${local.name}-parameter-access"
  role = aws_iam_role.execution.id

  policy = jsonencode({
    Version = "2012-10-17"

    Statement = [
      {
        Sid    = "ReadApplicationSecrets"
        Effect = "Allow"

        Action = [
          "ssm:GetParameters"
        ]

        Resource = values(local.parameter_arns)
      }
    ]
  })
}

output "parameter_arns" {
  description = "Application parameter references"
  value       = local.parameter_arns
}