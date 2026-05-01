# Phase 11 — AWS Deployment + Observability

Productionise everything to AWS Mumbai (ap-south-1) primary with
Hyderabad (ap-south-2) DR. From this phase onward there is no more
"local only".

> Read `docs/12-deployment-devops.md` end-to-end before starting.

## Deliverables

### IaC repo structure (inside the same monorepo)
```
infra/
├── terraform/
│   ├── modules/
│   │   ├── vpc/
│   │   ├── eks/
│   │   ├── rds/
│   │   ├── elasticache/
│   │   ├── msk/
│   │   ├── s3/
│   │   ├── iam/
│   │   ├── kms/
│   │   ├── secrets/
│   │   ├── waf/
│   │   ├── observability/
│   │   └── dr/
│   ├── envs/
│   │   ├── staging/
│   │   └── production/
│   └── README.md
├── helm/
│   ├── charts/
│   │   ├── service/                # generic service chart
│   │   ├── strategy-engine/
│   │   └── backtesting-engine/
│   └── values/{staging,production}/
├── argocd/
│   ├── apps-of-apps.yaml
│   └── projects/
└── runbooks/
    ├── order-reconciliation-drift.md
    ├── broker-outage.md
    ├── kafka-lag-spike.md
    ├── db-failover.md
    ├── kill-switch-engaged-at-scale.md
    ├── kms-key-rotation.md
    └── prod-data-restore.md
```

### Environments
- **staging.arthlogic.in** — full prod-like; broker sandbox accounts;
  anonymised seed data.
- **arthlogic.in / api.arthlogic.in / app.arthlogic.in** — production.

### AWS resources (Terraform)
- VPC across 3 AZs.
- EKS cluster + Karpenter.
- Node groups: general, quant, spot.
- RDS Postgres 16 Multi-AZ + read replica in DR region.
- ElastiCache Redis 7 cluster mode + encryption.
- MSK (Kafka) 3 brokers; or self-managed Redpanda on EKS as a cost
  alternative — pick MSK for staging/prod, Redpanda for ephemeral.
- S3 buckets: reports, audit (Object Lock), kyc, terraform-state.
- KMS CMKs per data category; rotation enabled.
- Secrets Manager + IRSA bindings.
- WAF + CloudFront + ALB + ACM cert via DNS validation.
- Route53 zones with health-checked failover.

### Observability stack
- OpenTelemetry collector deployed via Helm.
- Prometheus + Grafana + Loki + Tempo (LGTM) on EKS.
- Pre-built dashboards committed under `infra/grafana/dashboards/`.
- Alertmanager → PagerDuty + Slack.
- Status page integration (Atlassian Statuspage or statuspage.io).

### CI/CD
- GitHub Actions:
  - On main → build images, push to ECR, ArgoCD sync staging,
    run E2E.
  - On signed tag → promote, ArgoCD sync prod with canary 10/50/100.
  - Auto-rollback on SLO burn > threshold.
- ArgoCD app-of-apps; one Argo Application per environment per
  service.
- Atlantis for Terraform PR review.

### Secrets management
- AWS Secrets Manager + External Secrets Operator → K8s Secret.
- Strict naming: `/arthlogic/<env>/<service>/<key>`.
- Rotation:
  - DB master credentials: 30 days.
  - JWT signing keys: 90 days, rolling key set with `kid`.
  - Broker tokens: per refresh cycle.

### Backups & DR
- RDS automated backups + snapshot before every prod deploy.
- Point-in-time recovery validated weekly.
- Cross-region S3 replication enabled.
- DR drill quarterly; runbook automated where possible.

### Security baseline
- GuardDuty, Security Hub, Config, CloudTrail, VPC flow logs, KMS
  audit events all on.
- IRSA for every service account.
- No public-IP nodes.
- Trivy scan in CI for container images; block on Critical CVEs.
- ECR image-signing with cosign; admission controller verifies.

### Cost
- Tagging: env, service, team, cost-center. Enforced via Sentinel /
  OPA in Terraform.
- Cost dashboard published.
- Reserved/Savings Plans plan after 6 months in prod.

### SLO + alert wiring
Wire all SLOs from `docs/12-deployment-devops.md`. Each service's
chart includes default Prometheus rules; overridable per env.

### Runbooks
At least the 7 listed under `infra/runbooks/`. Each runbook is
markdown with severity, symptoms, dashboard links, step-by-step,
escalation, and post-mortem template.

### Acceptance
- Staging and production environments come up cleanly via `terraform
  apply` + ArgoCD sync.
- Smoke tests green in both environments.
- A simulated DB failover and a simulated Kafka broker loss both
  recover within SLO.
- A simulated broker outage triggers circuit breaker and notifies ops.

### Output
- PHASE_LOG.md with environment URLs (staging), SLO dashboards, and
  the cost run-rate snapshot.

## Stop after Phase 11 and wait for confirmation.
