import { Kafka, Producer, CompressionTypes } from 'kafkajs';
import { config } from '../config.js';
import { createLogger } from '@arthlogic/logger';

const log = createLogger('order-service');

let producer: Producer;

export async function connectProducer(): Promise<void> {
  const kafka = new Kafka({
    clientId: config.KAFKA_CLIENT_ID,
    brokers: config.KAFKA_BROKERS,
    ssl: config.KAFKA_SSL,
  });
  producer = kafka.producer({ allowAutoTopicCreation: false });
  await producer.connect();
  log.info('Kafka producer connected');
}

export async function disconnectProducer(): Promise<void> {
  await producer?.disconnect();
}

export async function publishOrderEvent(event: Record<string, unknown>): Promise<void> {
  await producer.send({
    topic: 'order_events',
    compression: CompressionTypes.GZIP,
    messages: [{ key: String(event['orderId'] ?? ''), value: JSON.stringify(event) }],
  });
}

export async function publishTradeEvent(event: Record<string, unknown>): Promise<void> {
  await producer.send({
    topic: 'trade_events',
    compression: CompressionTypes.GZIP,
    messages: [{ key: String(event['userId'] ?? ''), value: JSON.stringify(event) }],
  });
}
