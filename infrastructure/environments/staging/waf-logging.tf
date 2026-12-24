resource "aws_cloudwatch_log_group" "waf" {
  # checkov:skip=CKV_AWS_158:Staging uses default CloudWatch AES-256-GCM encryption to avoid recurring customer-managed KMS costs.

  provider = aws.us_east_1

  name              = "aws-waf-logs-aegis-staging"
  retention_in_days = 365

  tags = {
    Name      = "aegis-staging-waf-logs"
    Component = "web-security"
  }
}

resource "aws_wafv2_web_acl_logging_configuration" "staging" {
  count = var.waf_enabled && var.alb_enabled ? 1 : 0

  provider = aws.us_east_1

  resource_arn = module.waf[0].web_acl_arn

  log_destination_configs = [
    aws_cloudwatch_log_group.waf.arn
  ]

  redacted_fields {
    single_header {
      name = "authorization"
    }
  }

  redacted_fields {
    single_header {
      name = "cookie"
    }
  }

  redacted_fields {
    query_string {}
  }

  logging_filter {
    default_behavior = "DROP"

    filter {
      behavior    = "KEEP"
      requirement = "MEETS_ANY"

      condition {
        action_condition {
          action = "BLOCK"
        }
      }
    }
  }
}

output "waf_log_group_name" {
  description = "CloudWatch log group for blocked WAF requests"
  value       = aws_cloudwatch_log_group.waf.name
}
