resource "aws_ecr_repository" "this" {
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
        rulePriority = 2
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