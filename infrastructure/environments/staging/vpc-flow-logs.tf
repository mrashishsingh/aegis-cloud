data "aws_caller_identity" "flow_logs" {}

resource "aws_cloudwatch_log_group" "vpc_flow" {
  # checkov:skip=CKV_AWS_158:Staging uses default CloudWatch AES-256-GCM encryption to avoid recurring customer-managed KMS costs.

  name              = "/aegis/staging/vpc-flow-logs"
  retention_in_days = 365

  tags = {
    Name      = "aegis-staging-vpc-flow-logs"
    Component = "network-security"
  }
}

resource "aws_iam_role" "vpc_flow_logs" {
  name = "aegis-staging-vpc-flow-logs-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"

    Statement = [
      {
        Effect = "Allow"

        Principal = {
          Service = "vpc-flow-logs.amazonaws.com"
        }

        Action = "sts:AssumeRole"

        Condition = {
          StringEquals = {
            "aws:SourceAccount" = data.aws_caller_identity.flow_logs.account_id
          }

          ArnLike = {
            "aws:SourceArn" = "arn:aws:ec2:ap-south-1:${data.aws_caller_identity.flow_logs.account_id}:vpc-flow-log/*"
          }
        }
      }
    ]
  })

  tags = {
    Name = "aegis-staging-vpc-flow-logs-role"
  }
}

resource "aws_iam_role_policy" "vpc_flow_logs" {
  name = "aegis-staging-vpc-flow-logs-policy"
  role = aws_iam_role.vpc_flow_logs.id

  policy = jsonencode({
    Version = "2012-10-17"

    Statement = [
      {
        Sid    = "PublishVPCFlowLogs"
        Effect = "Allow"

        Action = [
          "logs:CreateLogStream",
          "logs:PutLogEvents",
          "logs:DescribeLogStreams"
        ]

        Resource = [
          aws_cloudwatch_log_group.vpc_flow.arn,
          "${aws_cloudwatch_log_group.vpc_flow.arn}:*"
        ]
      },
      {
        Sid    = "ReadLogGroupMetadata"
        Effect = "Allow"

        Action = [
          "logs:DescribeLogGroups"
        ]

        Resource = "*"
      }
    ]
  })
}

resource "aws_flow_log" "staging" {
  vpc_id = module.vpc.vpc_id

  traffic_type             = "REJECT"
  log_destination_type     = "cloud-watch-logs"
  log_destination          = aws_cloudwatch_log_group.vpc_flow.arn
  iam_role_arn             = aws_iam_role.vpc_flow_logs.arn
  max_aggregation_interval = 600

  depends_on = [
    aws_iam_role_policy.vpc_flow_logs
  ]

  tags = {
    Name      = "aegis-staging-rejected-traffic"
    Component = "network-security"
  }
}

output "vpc_flow_log_id" {
  description = "VPC Flow Log ID"
  value       = aws_flow_log.staging.id
}

output "vpc_flow_log_group" {
  description = "CloudWatch destination for rejected traffic"
  value       = aws_cloudwatch_log_group.vpc_flow.name
}
