terraform {
  backend "s3" {
    key            = "production/terraform.tfstate"
    region         = "ap-south-1"
    encrypt        = true
    dynamodb_table = "aegis-cloud-tf-locks"
  }
}