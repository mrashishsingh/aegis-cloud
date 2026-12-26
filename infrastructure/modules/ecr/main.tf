resource "aws_ecr_repository" "this" {
  #checkov:skip=CKV_AWS_136:Existing staging repositories use AES256. KMS requires migration.

  lifecycle {
    precondition {
      condition     = var.environment == "staging" && var.project_name == "aegis" && contains(["frontend", "backend"], each.key)
      error_message = "Encryption exception restricted to Aegis staging repositories."
    }
  }

  for_each = var.repositories

  name = "${var.project_name}-${var.environment}-${each.value}"

  image_tag_mutability = "IMMUTABLE"
  force_delete         = false

  image_scanning_configuration {
    scan_on_push = true
  }

  encryption_configuration {
    encryption_type = "AES256"
  }

  tags = {
    Name        = "${var.project_name}-${each.value}"
    Environment = var.environment
    ManagedBy   = "OpenTofu"
  }
}

resource "aws_ecr_lifecycle_policy" "this" {
  for_each = aws_ecr_repository.this

  repository = each.value.name

  policy = jsonencode({
    rules = [
      {
        rulePriority = 1
        description  = "Protect verified staging release 076bada"

        selection = {
          tagStatus = "tagged"
          tagPatternList = [
            "ci-076bada1157e8601d10ad82efd715819e839a314-51539320506-1"
          ]
          countType   = "imageCountMoreThan"
          countNumber = 1
        }

        action = {
          type = "expire"
        }
      },
      {
        rulePriority = 2
        description  = "Keep the latest three CI images"

        selection = {
          tagStatus     = "tagged"
          tagPrefixList = ["ci-"]
          countType     = "imageCountMoreThan"
          countNumber   = var.image_retention_count
        }

        action = {
          type = "expire"
        }
      },
      {
        rulePriority = 3
        description  = "Remove untagged images after one day"

        selection = {
          tagStatus   = "untagged"
          countType   = "sinceImagePushed"
          countUnit   = "days"
          countNumber = 1
        }

        action = {
          type = "expire"
        }
      }
    ]
  })
}