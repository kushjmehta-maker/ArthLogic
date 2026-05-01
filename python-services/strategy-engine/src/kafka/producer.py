"""Kafka producer for strategy_signals and order_intents topics."""
from __future__ import annotations

import json
from confluent_kafka import Producer as KafkaProducer
from ..settings import Settings
import structlog

logger = structlog.get_logger()
_producer: KafkaProducer | None = None


def get_producer(settings: Settings) -> KafkaProducer:
    global _producer
    if _producer is None:
        _producer = KafkaProducer({
            "bootstrap.servers": settings.kafka_brokers,
            "client.id": settings.kafka_client_id,
            "compression.type": "gzip",
        })
    return _producer


def publish_signal(settings: Settings, signal: dict) -> None:
    producer = get_producer(settings)
    producer.produce(
        "strategy_signals",
        key=signal.get("strategy_id", ""),
        value=json.dumps(signal),
        callback=_delivery_report,
    )
    producer.poll(0)


def publish_order_intent(settings: Settings, intent: dict) -> None:
    producer = get_producer(settings)
    producer.produce(
        "order_intents",
        key=intent.get("user_id", ""),
        value=json.dumps(intent),
        callback=_delivery_report,
    )
    producer.poll(0)


def flush(settings: Settings) -> None:
    get_producer(settings).flush(timeout=10)


def _delivery_report(err, msg):
    if err:
        logger.error("Message delivery failed", error=str(err))
    else:
        logger.debug("Message delivered", topic=msg.topic(), partition=msg.partition())
