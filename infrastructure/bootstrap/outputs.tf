output "aws_connected" {
  value = length(data.aws_caller_identity.current.account_id) == 12
}

output "state_bucket" {
  description = "OpenTofu remote state bucket"
  value       = aws_s3_bucket.state.bucket
}

output "lock_table" {
  description = "DynamoDB state locking table"
  value       = aws_dynamodb_table.locks.name
}