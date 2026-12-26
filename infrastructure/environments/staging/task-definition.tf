variable "aegis_runtime" {
  type = object({
    origin  = string
    db_host = string

  })

  default = null
}

locals {
  aegis_digests = {
    frontend = "sha256:9d9f54cefda1ed74664ff25f06cc548a09a8518444d4cc17834272d9b3b90a61"
    backend  = "sha256:3ae56c6850b6ab7b0370f7028c1505ace8273484b7f5c8ab85654ad54f4ae453"
  }

  aegis_account = split(":", module.ecs.execution_role_arn)[4]

  aegis_params = "arn:aws:ssm:ap-south-1:${local.aegis_account}:parameter/aegis/staging"

  aegis_images = {
    for service, digest in local.aegis_digests :
    service => "${module.ecr.repository_urls[service]}@${digest}"
  }

  aegis_logs = {
    for service, group in module.monitoring.log_group_names :
    service => {
      logDriver = "awslogs"

      options = {
        awslogs-group         = group
        awslogs-region        = "ap-south-1"
        awslogs-stream-prefix = "ecs"
      }
    }
  }
}

resource "aws_ecs_task_definition" "wallet" {
  # Retain previous task revisions for controlled deployment rollback.
  skip_destroy = true

  lifecycle {
    create_before_destroy = true
  }

  count = var.aegis_runtime == null ? 0 : 1

  family                   = "aegis-staging-wallet"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"

  cpu    = "256"
  memory = "512"

  execution_role_arn = module.ecs.execution_role_arn
  task_role_arn      = module.ecs.task_role_arn

  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "X86_64"
  }

  volume {
    name = "nginx-tmp"
  }

  container_definitions = jsonencode([
    {
      name = "redis"

      image = "docker.io/library/redis@sha256:7f7d30b7fdd09467bac58198a1f166dd69789d348d4fe859cccb20e0cf287fbe"

      essential              = true
      memory                 = 128
      user                   = "redis"
      readonlyRootFilesystem = true

      logConfiguration = local.aegis_logs.backend

      entryPoint = ["/bin/sh", "-ec"]

      command = [
        <<-REDIS
        case "$AEGIS_REDIS_PASSWORD" in
          ''|*[!0-9a-fA-F]*) exit 1 ;;
        esac
        test "$(printf %s "$AEGIS_REDIS_PASSWORD" | wc -c)" -eq 64
        exec redis-server - <<EOF
        bind 127.0.0.1
        port 6379
        protected-mode yes
        requirepass $AEGIS_REDIS_PASSWORD
        maxmemory 64mb
        maxmemory-policy noeviction
        appendonly no
        save ""
        EOF
        REDIS
      ]

      secrets = [
        {
          name      = "AEGIS_REDIS_PASSWORD"
          valueFrom = "${local.aegis_params}/redis-password"
        }
      ]

      healthCheck = {
        command = [
          "CMD-SHELL",
          "REDISCLI_AUTH=\"$AEGIS_REDIS_PASSWORD\" redis-cli -h 127.0.0.1 ping | grep -qx PONG"
        ]

        interval    = 15
        timeout     = 5
        retries     = 3
        startPeriod = 15
      }
    },

    {
      dependsOn = [
        {
          containerName = "redis"
          condition     = "HEALTHY"
        }
      ]

      name                   = "backend"
      image                  = local.aegis_images.backend
      essential              = true
      readonlyRootFilesystem = true

      logConfiguration = local.aegis_logs.backend

      environment = [
        {
          name  = "AEGIS_RUNTIME"
          value = "ecs"
        },
        {
          name  = "AEGIS_BIND"
          value = "127.0.0.1"
        },
        {
          name  = "AEGIS_PORT"
          value = "5000"
        },
        {
          name  = "AEGIS_PROXY"
          value = "nginx"
        },
        {
          name  = "AEGIS_ORIGIN"
          value = var.alb_enabled && var.app_enabled ? "https://${aws_cloudfront_distribution.wallet[0].domain_name}" : var.aegis_runtime.origin
        },
        {
          name  = "AEGIS_DB_HOST"
          value = var.aegis_runtime.db_host
        },
        {
          name  = "AEGIS_REDIS_HOST"
          value = "127.0.0.1"
        }
      ]

      secrets = [
        {
          name      = "AEGIS_DB_PASSWORD"
          valueFrom = "${local.aegis_params}/db-password"
        },
        {
          name      = "AEGIS_REDIS_PASSWORD"
          valueFrom = "${local.aegis_params}/redis-password"
        },
        {
          name      = "AEGIS_JWT_SECRET"
          valueFrom = "${local.aegis_params}/jwt-secret"
        }
      ]

      healthCheck = {
        command = [
          "CMD",
          "node",
          "-e",
          "fetch('http://127.0.0.1:5000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
        ]

        interval    = 30
        timeout     = 5
        retries     = 3
        startPeriod = 45
      }
    },

    {
      name                   = "frontend"
      image                  = local.aegis_images.frontend
      essential              = true
      readonlyRootFilesystem = true

      logConfiguration = local.aegis_logs.frontend

      command = [
        "-c",
        "/etc/nginx/nginx.ecs.conf"
      ]

      dependsOn = [
        {
          containerName = "backend"
          condition     = "HEALTHY"
        }
      ]

      portMappings = [
        {
          containerPort = 8080
          protocol      = "tcp"
        }
      ]

      mountPoints = [
        {
          sourceVolume  = "nginx-tmp"
          containerPath = "/tmp"
          readOnly      = false
        }
      ]

      healthCheck = {
        command = [
          "CMD-SHELL",
          "wget -qO- http://127.0.0.1:8080/api/live >/dev/null || exit 1"
        ]

        interval    = 30
        timeout     = 5
        retries     = 3
        startPeriod = 15
      }
    }
  ])
}

output "wallet_task_definition_arn" {
  value = one(aws_ecs_task_definition.wallet[*].arn)
}