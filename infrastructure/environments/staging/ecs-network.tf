resource "aws_security_group" "ecs_task" {
  name        = "aegis-staging-ecs-task-sg"
  description = "Dedicated security group for staging ECS task"
  vpc_id      = module.vpc.vpc_id

  tags = {
    Name      = "aegis-staging-ecs-task-sg"
    Component = "ecs"
  }
}

resource "aws_vpc_security_group_egress_rule" "ecs_https" {
  security_group_id = aws_security_group.ecs_task.id

  description = "Outbound HTTPS for container registries and AWS APIs"

  ip_protocol = "tcp"
  from_port   = 443
  to_port     = 443
  cidr_ipv4   = "0.0.0.0/0"

  tags = {
    Name = "aegis-ecs-https-egress"
  }
}

resource "aws_vpc_security_group_egress_rule" "ecs_database" {
  security_group_id = aws_security_group.ecs_task.id

  referenced_security_group_id = module.security.database_sg_id

  description = "Allow ECS to connect to private Aurora PostgreSQL"

  ip_protocol = "tcp"
  from_port   = 5432
  to_port     = 5432

  tags = {
    Name = "aegis-ecs-database-egress"
  }
}

resource "aws_vpc_security_group_ingress_rule" "database_from_ecs" {
  security_group_id = module.security.database_sg_id

  referenced_security_group_id = aws_security_group.ecs_task.id

  description = "Allow PostgreSQL connections from ECS task"

  ip_protocol = "tcp"
  from_port   = 5432
  to_port     = 5432

  tags = {
    Name = "aegis-database-ecs-ingress"
  }
}

output "ecs_task_security_group_id" {
  description = "Dedicated ECS task security group"
  value       = aws_security_group.ecs_task.id
}
