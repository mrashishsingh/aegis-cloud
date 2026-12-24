data "aws_cloudfront_response_headers_policy" "security" {
  count = var.alb_enabled ? 1 : 0

  name = "Managed-SecurityHeadersPolicy"
}

variable "cloudfront_enabled" {
  description = "Enable public access through CloudFront"
  type        = bool
  default     = false
}

data "aws_cloudfront_cache_policy" "disabled" {
  count = var.alb_enabled ? 1 : 0

  name = "Managed-CachingDisabled"
}

data "aws_cloudfront_origin_request_policy" "viewer" {
  count = var.alb_enabled ? 1 : 0

  name = "Managed-AllViewerExceptHostHeader"
}

resource "aws_cloudfront_distribution" "wallet" {
  #checkov:skip=CKV2_AWS_42:Staging uses the AWS-provided cloudfront.net domain and default TLS certificate. Review before adding a custom domain.
  count = var.alb_enabled ? 1 : 0

  web_acl_id = var.waf_enabled ? module.waf[0].web_acl_arn : null

  lifecycle {
    precondition {
      condition     = !var.cloudfront_enabled || var.waf_enabled
      error_message = "Enable AWS WAF before enabling public CloudFront access."
    }
  }

  enabled             = var.cloudfront_enabled
  is_ipv6_enabled     = true
  comment             = "Aegis Cloud staging distribution"
  default_root_object = "index.html"

  http_version        = "http2"
  price_class         = "PriceClass_200"
  wait_for_deployment = true

  origin {
    domain_name = aws_lb.internal[0].dns_name
    origin_id   = "aegis-private-alb"

    vpc_origin_config {
      vpc_origin_id = aws_cloudfront_vpc_origin.wallet[0].id
    }
  }

  default_cache_behavior {
    target_origin_id = "aegis-private-alb"

    viewer_protocol_policy = "redirect-to-https"

    allowed_methods = [
      "GET",
      "HEAD",
      "OPTIONS"
    ]

    cached_methods = [
      "GET",
      "HEAD"
    ]

    cache_policy_id            = data.aws_cloudfront_cache_policy.disabled[0].id
    response_headers_policy_id = data.aws_cloudfront_response_headers_policy.security[0].id

    compress = true
  }

  ordered_cache_behavior {
    path_pattern     = "/api/*"
    target_origin_id = "aegis-private-alb"

    viewer_protocol_policy = "https-only"

    allowed_methods = [
      "GET",
      "HEAD",
      "OPTIONS",
      "PUT",
      "POST",
      "PATCH",
      "DELETE"
    ]

    cached_methods = [
      "GET",
      "HEAD"
    ]

    cache_policy_id            = data.aws_cloudfront_cache_policy.disabled[0].id
    response_headers_policy_id = data.aws_cloudfront_response_headers_policy.security[0].id

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.viewer_ip[0].arn
    }

    origin_request_policy_id = data.aws_cloudfront_origin_request_policy.viewer[0].id

    compress = false
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }

  tags = {
    Name        = "aegis-staging-cloudfront"
    Project     = "Aegis-Cloud"
    Environment = "staging"
  }
}

output "cloudfront_domain" {
  description = "CloudFront distribution domain"
  value       = one(aws_cloudfront_distribution.wallet[*].domain_name)
}

output "cloudfront_distribution_id" {
  description = "CloudFront distribution ID"
  value       = one(aws_cloudfront_distribution.wallet[*].id)
}
