terraform {
  required_version = ">= 1.8"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.50"
    }
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = "~> 2.30"
    }
    helm = {
      source  = "hashicorp/helm"
      version = "~> 2.14"
    }
  }
  backend "s3" {
    bucket         = "arthlogic-terraform-state"
    key            = "prod/terraform.tfstate"
    region         = "ap-south-1"
    encrypt        = true
    dynamodb_table = "arthlogic-tf-lock"
  }
}

provider "aws" {
  region = var.aws_region
  default_tags {
    tags = {
      Project     = "arthlogic"
      Environment = var.environment
      ManagedBy   = "terraform"
    }
  }
}

# ─── Networking ────────────────────────────────────────────────────────────────
module "networking" {
  source      = "./modules/networking"
  name_prefix = "${var.name_prefix}-${var.environment}"
  vpc_cidr    = var.vpc_cidr
  azs         = var.availability_zones
}

# ─── EKS Cluster ──────────────────────────────────────────────────────────────
module "eks" {
  source           = "./modules/eks"
  cluster_name     = "${var.name_prefix}-${var.environment}"
  cluster_version  = var.eks_version
  vpc_id           = module.networking.vpc_id
  subnet_ids       = module.networking.private_subnet_ids
  node_groups      = var.eks_node_groups
}

# ─── RDS PostgreSQL ───────────────────────────────────────────────────────────
module "rds" {
  source             = "./modules/rds"
  identifier         = "${var.name_prefix}-${var.environment}"
  engine_version     = "16.2"
  instance_class     = var.rds_instance_class
  allocated_storage  = var.rds_storage_gb
  db_name            = "arthlogic"
  vpc_id             = module.networking.vpc_id
  subnet_ids         = module.networking.database_subnet_ids
  allowed_sg_ids     = [module.eks.node_security_group_id]
  multi_az           = var.environment == "prod"
}

# ─── ElastiCache Redis ────────────────────────────────────────────────────────
resource "aws_elasticache_replication_group" "redis" {
  replication_group_id       = "${var.name_prefix}-${var.environment}"
  description                = "Arthlogic Redis cluster"
  engine                     = "redis"
  engine_version             = "7.1"
  node_type                  = var.redis_node_type
  num_cache_clusters         = var.environment == "prod" ? 2 : 1
  parameter_group_name       = "default.redis7"
  subnet_group_name          = aws_elasticache_subnet_group.redis.name
  security_group_ids         = [aws_security_group.redis.id]
  at_rest_encryption_enabled = true
  transit_encryption_enabled = true
  automatic_failover_enabled = var.environment == "prod"
}

resource "aws_elasticache_subnet_group" "redis" {
  name       = "${var.name_prefix}-${var.environment}-redis"
  subnet_ids = module.networking.private_subnet_ids
}

resource "aws_security_group" "redis" {
  name   = "${var.name_prefix}-${var.environment}-redis-sg"
  vpc_id = module.networking.vpc_id

  ingress {
    from_port       = 6379
    to_port         = 6379
    protocol        = "tcp"
    security_groups = [module.eks.node_security_group_id]
  }
}

# ─── MSK (Kafka) ──────────────────────────────────────────────────────────────
resource "aws_msk_cluster" "kafka" {
  cluster_name           = "${var.name_prefix}-${var.environment}"
  kafka_version          = "3.7.0"
  number_of_broker_nodes = var.environment == "prod" ? 3 : 1

  broker_node_group_info {
    instance_type  = var.kafka_instance_type
    client_subnets = module.networking.private_subnet_ids
    storage_info {
      ebs_storage_info { volume_size = 100 }
    }
    security_groups = [aws_security_group.kafka.id]
  }

  encryption_info {
    encryption_in_transit { client_broker = "TLS_PLAINTEXT" }
  }
}

resource "aws_security_group" "kafka" {
  name   = "${var.name_prefix}-${var.environment}-kafka-sg"
  vpc_id = module.networking.vpc_id

  ingress {
    from_port       = 9092
    to_port         = 9092
    protocol        = "tcp"
    security_groups = [module.eks.node_security_group_id]
  }
}

# ─── S3 (backtesting results) ─────────────────────────────────────────────────
resource "aws_s3_bucket" "backtest_results" {
  bucket = "${var.name_prefix}-${var.environment}-backtest-results"
}

resource "aws_s3_bucket_versioning" "backtest_results" {
  bucket = aws_s3_bucket.backtest_results.id
  versioning_configuration { status = "Enabled" }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "backtest_results" {
  bucket = aws_s3_bucket.backtest_results.id
  rule {
    apply_server_side_encryption_by_default { sse_algorithm = "AES256" }
  }
}

# ─── ECR Repositories ─────────────────────────────────────────────────────────
locals {
  services = [
    "api-gateway", "auth-service", "user-service", "broker-service",
    "order-service", "risk-service", "portfolio-service", "notification-service",
    "billing-service", "strategy-engine", "backtesting-engine", "admin-bff", "web"
  ]
}

resource "aws_ecr_repository" "services" {
  for_each             = toset(local.services)
  name                 = "arthlogic/${each.key}"
  image_tag_mutability = "IMMUTABLE"
  image_scanning_configuration { scan_on_push = true }
}

# ─── ACM Certificate ──────────────────────────────────────────────────────────
resource "aws_acm_certificate" "main" {
  domain_name               = var.domain_name
  subject_alternative_names = ["*.${var.domain_name}", "api.${var.domain_name}"]
  validation_method         = "DNS"
  lifecycle { create_before_destroy = true }
}
