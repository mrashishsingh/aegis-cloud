provider "aws" {
  alias  = "us_east_1"
  region = "us-east-1"

  default_tags {
    tags = {
      Project     = "Aegis-Cloud"
      Environment = "staging"
      ManagedBy   = "OpenTofu"
    }
  }
}

variable "waf_enabled" {
  description = "Enable AWS WAF protection"
  type        = bool
  default     = false
}

module "waf" {
  count = var.waf_enabled && var.alb_enabled ? 1 : 0

  source = "../../modules/waf"

  providers = {
    aws = aws.us_east_1
  }

  project_name = "aegis"
  environment  = "staging"
  rate_limit   = 1000
}

output "waf_web_acl_arn" {
  description = "CloudFront WAF Web ACL ARN"
  value       = one(module.waf[*].web_acl_arn)
}

output "waf_capacity" {
  description = "WAF capacity units"
  value       = one(module.waf[*].web_acl_capacity)
}
