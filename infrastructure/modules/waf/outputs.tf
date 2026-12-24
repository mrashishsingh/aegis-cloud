output "web_acl_arn" {
  description = "AWS WAF Web ACL ARN"
  value       = aws_wafv2_web_acl.main.arn
}

output "web_acl_id" {
  description = "AWS WAF Web ACL ID"
  value       = aws_wafv2_web_acl.main.id
}

output "web_acl_capacity" {
  description = "Web ACL capacity units"
  value       = aws_wafv2_web_acl.main.capacity
}
