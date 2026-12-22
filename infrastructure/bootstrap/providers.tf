provider "aws" {
  region = "ap-south-1"

  default_tags {
    tags = {
      Project     = "Aegis-Cloud"
      Environment = "staging"
      ManagedBy   = "OpenTofu"
    }
  }
}