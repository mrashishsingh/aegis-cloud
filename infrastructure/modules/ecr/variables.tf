variable "project_name" {
  description = "Project name"
  type        = string
}

variable "environment" {
  description = "Deployment environment"
  type        = string
}

variable "repositories" {
  description = "Container repositories"
  type        = set(string)
}

variable "image_retention_count" {
  description = "Maximum number of CI images to retain"
  type        = number
  default     = 3
}

variable "protected_release_tags" {
  description = "Verified baseline and candidate release tags"

  type = object({
    baseline  = string
    candidate = string
  })

  validation {
    condition = (
      var.protected_release_tags.baseline != var.protected_release_tags.candidate &&
      alltrue([
        for tag in values(var.protected_release_tags) :
        can(regex("^ci-[0-9a-f]{40}-[0-9]+-[0-9]+$", tag))
      ])
    )

    error_message = "Provide two distinct verified CI release tags."
  }
}
