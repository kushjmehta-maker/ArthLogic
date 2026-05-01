# Runbook: Kafka Consumer Lag

**Alert:** `KafkaConsumerLagHigh` — consumer group lag >10k  
**Severity:** Warning → Critical (depends on topic)

---

## Critical topics (ordered by priority)
1. `order_intents` — strategy signals → order-service
2. `order_state_changes` — OMS state machine events
3. `trade_events` — fills → portfolio-service (P&L impact)
4. `risk_evaluations` — risk events
5. `notification_events` — user notifications (can lag)

---

## Diagnosis

### Check lag per consumer group
```bash
kubectl -n arthlogic-prod exec -it deploy/order-service -- \
  kafka-consumer-groups.sh \
    --bootstrap-server $KAFKA_BROKERS \
    --describe --all-groups 2>/dev/null | grep -E "LAG|GROUP"
```

### Check consumer throughput
```promql
rate(kafka_consumer_records_consumed_total{group=~"order.*"}[5m])
```

### Check producer rate (is lag growing or stable?)
```promql
rate(kafka_producer_record_send_total{topic=~"order.*"}[5m])
```

---

## Remediation

### Scale up consumers
```bash
kubectl -n arthlogic-prod scale deploy/order-service --replicas=6
```

### Check for poison pill messages
```bash
# Inspect stuck messages
kubectl -n arthlogic-prod exec -it deploy/order-service -- \
  kafka-console-consumer.sh \
    --bootstrap-server $KAFKA_BROKERS \
    --topic order_intents \
    --from-beginning \
    --max-messages 5 \
    --property print.offset=true
```

### Reset consumer offset (LAST RESORT — use for dead-letter replay only)
```bash
# Only after understanding the cause — this skips messages!
kafka-consumer-groups.sh \
  --bootstrap-server $KAFKA_BROKERS \
  --group order-service-cg \
  --topic order_intents \
  --reset-offsets \
  --to-latest \
  --execute
```

---

## Post-incident
- Check for message processing errors (DLQ topic: `<topic>.dlq`)
- If messages were skipped, replay from DLQ using consumer replay script
- Investigate slow processing (DB latency, downstream service latency)
