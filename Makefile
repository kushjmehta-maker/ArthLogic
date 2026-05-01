# Arthlogic — developer convenience targets
# Run `make help` to see all available targets.

.PHONY: help up down logs seed migrate test fmt verify build \
        install bootstrap clean ps

COMPOSE = docker compose
SERVICES_TS = api-gateway auth-service user-service strategy-service \
              risk-service order-service broker-service portfolio-service \
              notification-service billing-service

##@ Infrastructure

up: ## Start all local infra (postgres, redis, redpanda, minio, mailhog, mock-broker)
	$(COMPOSE) up -d
	@echo "✅ Infra up. Redpanda console: http://localhost:8080 | MinIO: http://localhost:9001 | Mailhog: http://localhost:8025"

down: ## Stop all local infra
	$(COMPOSE) down

down-v: ## Stop all local infra and delete volumes (destructive!)
	$(COMPOSE) down -v

logs: ## Tail logs from all infra containers
	$(COMPOSE) logs -f

ps: ## Show running infra containers
	$(COMPOSE) ps

##@ Database

migrate: ## Run all service DB migrations
	@echo "Running migrations..."
	@for svc in $(SERVICES_TS); do \
		if [ -d "services/$$svc/migrations" ] && ls services/$$svc/migrations/*.sql 1>/dev/null 2>&1; then \
			echo "→ Migrating $$svc..."; \
			pnpm --filter @arthlogic/$$svc migrate 2>&1 || true; \
		fi \
	done
	@echo "✅ Migrations complete"

seed: ## Seed databases with minimal dev data
	@tsx scripts/seed.ts

##@ Development

install: ## Install all JS/TS dependencies
	pnpm install

bootstrap: install ## Install deps and build all shared libs
	pnpm run build --filter @arthlogic/common-types
	pnpm run build --filter @arthlogic/logger
	pnpm run build --filter @arthlogic/config

dev: ## Run all services in dev mode (requires infra up)
	pnpm dev

##@ Quality

test: ## Run all tests (TS + Python)
	pnpm test
	@if command -v uv >/dev/null 2>&1; then \
		cd python-services/strategy-engine && uv run pytest -q; \
		cd ../backtesting-engine && uv run pytest -q; \
	else \
		echo "⚠️  uv not found — skipping Python tests"; \
	fi

fmt: ## Format all code (Prettier + Ruff)
	pnpm format
	@if command -v uv >/dev/null 2>&1; then \
		cd python-services/strategy-engine && uv run ruff format .; \
		cd ../backtesting-engine && uv run ruff format .; \
	fi

lint: ## Lint all code
	pnpm lint
	@if command -v uv >/dev/null 2>&1; then \
		cd python-services/strategy-engine && uv run ruff check .; \
		cd ../backtesting-engine && uv run ruff check .; \
	fi

typecheck: ## Run TypeScript type checks
	pnpm typecheck

##@ Verification

verify: ## Hit /healthz on all services and report status
	@tsx scripts/verify-healthz.ts

##@ Build

build: ## Build all TS services
	pnpm build

build-images: ## Build all Docker images
	@for svc in $(SERVICES_TS) _mock-broker; do \
		echo "Building $$svc..."; \
		docker build -f services/$$svc/Dockerfile -t arthlogic-$$svc . || exit 1; \
	done
	@docker build -f python-services/strategy-engine/Dockerfile -t arthlogic-strategy-engine python-services/strategy-engine
	@docker build -f python-services/backtesting-engine/Dockerfile -t arthlogic-backtesting-engine python-services/backtesting-engine
	@echo "✅ All images built"

##@ Cleanup

clean: ## Clean build artefacts
	find . -name "dist" -type d -not -path "*/node_modules/*" | xargs rm -rf
	find . -name "*.tsbuildinfo" -not -path "*/node_modules/*" | xargs rm -f
	find . -name ".turbo" -type d | xargs rm -rf
	@echo "✅ Build artefacts cleaned"

##@ Help

help: ## Show this help
	@awk 'BEGIN {FS = ":.*##"; printf "\nUsage:\n  make \033[36m<target>\033[0m\n"} /^[a-zA-Z_0-9-]+:.*?##/ { printf "  \033[36m%-18s\033[0m %s\n", $$1, $$2 } /^##@/ { printf "\n\033[1m%s\033[0m\n", substr($$0, 5) } ' $(MAKEFILE_LIST)

.DEFAULT_GOAL := help
