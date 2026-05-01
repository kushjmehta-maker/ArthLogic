# 12 — Deployment, DevOps & Observability

## Environments
| Env       | Purpose                                | Domain                        | Data                  |
| --------- | -------------------------------------- | ----------------------------- | --------------------- |
| local     | dev laptop                             | http://localhost              | seeded fake data      |
| ci        | ephemeral on PR                        | per-PR ephemeral              | fixtures              |
| staging   | full prod-like; broker sandbox         | staging.arthlogic.in          | anonymised real-ish   |
| production| user-facing                            | arthlogic.in / api.arthlogic.in| real                  |

Promotion is **always** from staging to prod via signed tags.

## Cloud target (AWS, ap-south-1 Mumbai primary, ap-south-2 DR)

### Compute
- **EKS** (Kubernetes) for all services. Separate node groups for:
  - General (Node.js services, small)
  - Quant (Python, larger memory)
  - Spot (backtest workers, KEDA-scaled, interruption tolerant)
- **Karpenter** for autoscaling. **HPA** on services with high traffic.
- Strategy engine workers consume Kafka with consumer-group lag-based
  autoscaling.

### Data
- **RDS Postgres 16, Multi-AZ, Mumbai**, encrypted, automated backups
  35 days, PITR.
- **Read replica** in Hyderabad for DR + heavy reporting queries.
- **ElastiCache Redis 7** cluster mode, encrypted in-transit + at rest.
- **MSK** (managed Kafka) 3 brokers; or self-managed Redpanda for cost.
- **S3** for backtest reports, audit cold storage, KYC docs (Object
  Lock + KMS).

### Networking
- **VPC** with public + private subnets across 3 AZs.
- **CloudFront + WAF + ALB** in front of api-gateway and web app.
- **NAT gateway** for egress; allow-list (broker, Razorpay, KRA, S3).
- **PrivateLink** for AWS service traffic to stay off NAT.

### Security
- **AWS Secrets Manager** + IRSA. No long-lived AWS keys in containers.
- **KMS** customer-managed keys; rotation enabled.
- **GuardDuty + Security Hub + Config + CloudTrail** all on, day 1.
- **VPC flow logs** to S3.

### Edge
- Web app served by **CloudFront** + Next.js on Vercel (or self-hosted
  Next standalone behind ALB in production for full control). Default
  is Vercel for simplicity until we need otherwise.

## CI/CD

### Source control
- **GitHub** monorepo. Trunk-based. Short-lived feature branches.
- **CODEOWNERS** for each service.
- **Conventional commits** + semantic-release for shared libs.

### CI (GitHub Actions)
On every PR:
1. Lint (ESLint / Ruff) and format (Prettier / Black).
2. Type-check (`tsc --noEmit`, `mypy`).
3. Unit tests (Vitest / Pytest).
4. Build all changed services.
5. Run integration tests in docker-compose with seeded DBs.
6. Build Docker images; push to ECR with `:pr-<n>` tag for ephemeral env.
7. Deploy ephemeral env (k8s namespace per PR via Argo / Crossplane).
8. Smoke tests against ephemeral env.
9. Comment results on PR.

On main:
1. Same as PR plus:
2. Tag images with `:sha-<sha>` and `:main`.
3. Update staging via ArgoCD apply (gitops).
4. Run end-to-end test suite against staging.

On signed release tag (`v1.2.3`):
1. Promote images to `:v1.2.3`.
2. ArgoCD updates production manifest via PR (4-eyes review).
3. Canary deploy 10% → 50% → 100% with auto-rollback on SLO breach.

### Infrastructure as code
- **Terraform** for AWS account-level resources (VPC, EKS, RDS, MSK).
- **Helm** charts for app services.
- **ArgoCD** for gitops sync of cluster state.
- **Atlantis** for Terraform PR review + apply.

## Observability

### Logs
- Structured JSON logs from every service (shared `@arthlogic/logger`
  package).
- Shipped via **Vector** to **Loki**.
- Retention: 30 days online; archive to S3 365 days.
- PII masking enforced at logger layer (regex on email, phone, PAN).

### Metrics
- **OpenTelemetry SDK** in every service exposing Prometheus
  endpoints.
- **Prometheus** scrapes; **Grafana** dashboards.
- Per-service dashboards: RED (Rate, Errors, Duration) + queue depths.
- Business dashboards: signups, KYC pass-through, broker linkages,
  active deployments, daily traded volume, P&L distribution.

### Traces
- OpenTelemetry traces → **Tempo** (or Jaeger).
- Trace ID propagation across HTTP and Kafka headers.
- Sampling: 100% on errors and on order path; 10% otherwise.

### Alerts
- **PagerDuty** for S0/S1; **Slack** for S2/S3.
- Sample alerts:
  - api-gateway p99 > 1s for 5 min
  - order_intent → broker_acknowledged p95 > 2s for 5 min
  - risk-service error rate > 1% for 2 min (immediate page)
  - reconciliation lag > 120s
  - Kafka consumer lag > 30s for any critical topic
  - DB CPU > 80% for 10 min
  - Daily P&L distribution skew (more users losing big than usual)

### Status page
- **statuspage.io** or **Atlassian Statuspage** at status.arthlogic.in.

## SLOs
| Service               | SLI                                  | SLO    |
| --------------------- | ------------------------------------ | ------ |
| api-gateway           | availability                         | 99.9%  |
| api-gateway           | p99 latency                          | <500ms |
| order-service         | availability                         | 99.95% |
| order-service         | order_intent→broker_ack p95          | <800ms |
| risk-service          | rule eval p99                        | <50ms  |
| broker-service        | broker call success                  | >99%   |
| reconciliation        | order lag p95                        | <60s   |

Error budgets are tracked in Grafana dashboards; if a service burns
50% of monthly budget in 7 days, freeze feature work for that service
and focus on reliability.

## Backups & DR
- **RDS automated backups** 35 days + manual snapshot before every
  release.
- **Cross-region S3 replication** for audit + reports.
- **DR target**: RTO 4 hours, RPO 5 minutes.
- DR drill **quarterly**.
- **Postgres logical backup** weekly to S3 (encrypted) for long-term
  archive.

## Cost management
- Tagging convention: `env`, `service`, `team`, `cost-center`.
- AWS Cost Explorer + monthly review.
- Spot for non-critical workloads (backtest workers).
- Reserved/Savings Plans after stable workload (~6 months).

## Runbooks (live in `runbooks/` directory in repo)
- Order reconciliation discrepancy
- Broker outage
- Kafka consumer lag spike
- DB failover
- Kill switch engaged at scale
- Razorpay webhook flood
- KMS key rotation
- Production data restore drill

## Local developer experience
- **Docker Compose** with all infra (Postgres, Redis, Redpanda, MinIO,
  Mailhog, Mock Broker).
- **Tilt** or **Skaffold** as the watcher (optional).
- **mkcert** for local TLS to mirror prod.
- **Seed scripts** for common test scenarios.
- **Make targets**: `make up`, `make seed`, `make test`, `make migrate`.

## Release cadence
- Backend: weekly minor releases; hotfixes any time.
- Web frontend: continuous deploy on main (after tests).
- Mobile: bi-weekly to stores (post-Phase 12).

## Compliance & audit support
- All deployments leave an immutable record (git SHA, deployer, time,
  approvers).
- Audit log table replicated to S3 (Object Lock) on a daily job.
- Quarterly access review (who has prod access, why, when last used).
