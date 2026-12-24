data "aws_ec2_managed_prefix_list" "cloudfront" {
  count = var.alb_enabled ? 1 : 0

  name = "com.amazonaws.global.cloudfront.origin-facing"
}

resource "aws_vpc_security_group_ingress_rule" "alb_from_cloudfront" {
  count = var.alb_enabled ? 1 : 0

  security_group_id = aws_security_group.alb[0].id

  prefix_list_id = data.aws_ec2_managed_prefix_list.cloudfront[0].id

  description = "Allow CloudFront origin traffic to internal ALB"

  ip_protocol = "tcp"
  from_port   = 80
  to_port     = 80

  tags = {
    Name = "aegis-cloudfront-alb-ingress"
  }
}

resource "aws_cloudfront_vpc_origin" "wallet" {
  count = var.alb_enabled ? 1 : 0

  vpc_origin_endpoint_config {
    name = "aegis-staging-wallet-origin"

    arn = aws_lb.internal[0].arn

    http_port  = 80
    https_port = 443

    origin_protocol_policy = "http-only"

    origin_ssl_protocols {
      items    = ["TLSv1.2"]
      quantity = 1
    }
  }

  depends_on = [
    aws_lb_listener.internal,
    aws_vpc_security_group_ingress_rule.alb_from_cloudfront
  ]

  tags = {
    Name        = "aegis-staging-wallet-origin"
    Environment = "staging"
    Project     = "Aegis-Cloud"
  }
}

output "cloudfront_vpc_origin_id" {
  description = "CloudFront private VPC origin ID"
  value       = one(aws_cloudfront_vpc_origin.wallet[*].id)
}
