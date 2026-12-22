# OpenTofu remote state storage
resource "aws_s3_bucket" "state" {
  bucket = "aegis-cloud-tfstate-${data.aws_caller_identity.current.account_id}-ap-south-1"

  force_destroy = false

  lifecycle {
    prevent_destroy = true
  }

  tags = {
    Name = "aegis-cloud-tfstate"
  }
}

# State versioning
resource "aws_s3_bucket_versioning" "state" {
  bucket = aws_s3_bucket.state.id

  versioning_configuration {
    status = "Enabled"
  }
}

# Server-side encryption
resource "aws_s3_bucket_server_side_encryption_configuration" "state" {
  bucket = aws_s3_bucket.state.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

# Block all public access
resource "aws_s3_bucket_public_access_block" "state" {
  bucket = aws_s3_bucket.state.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# DynamoDB state locking
resource "aws_dynamodb_table" "locks" {
  name         = "aegis-cloud-tf-locks"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "LockID"

  attribute {
    name = "LockID"
    type = "S"
  }

  lifecycle {
    prevent_destroy = true
  }

  tags = {
    Name = "aegis-cloud-tf-locks"
  }
}