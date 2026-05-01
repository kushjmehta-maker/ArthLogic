#!/usr/bin/env sh
# Creates initial MinIO buckets after the server starts.
# Runs as a one-off job in docker-compose.

set -e

# Wait for MinIO to be ready
until mc alias set local http://minio:9000 "${MINIO_ROOT_USER}" "${MINIO_ROOT_PASSWORD}" 2>/dev/null; do
  echo "Waiting for MinIO..."
  sleep 2
done

mc mb --ignore-existing local/arthlogic-reports
mc mb --ignore-existing local/arthlogic-audit
mc mb --ignore-existing local/arthlogic-kyc

# Set retention policy on audit bucket (compliance: 7 years)
mc ilm import local/arthlogic-audit << 'EOF'
{
  "Rules": [
    {
      "ID": "audit-retention",
      "Status": "Enabled",
      "Expiration": { "Days": 2555 }
    }
  ]
}
EOF

echo "MinIO buckets initialised"
