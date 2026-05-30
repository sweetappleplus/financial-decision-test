# RabbitMQ → Telegram Microservices (NestJS)

A small, production-shaped microservice system built with **NestJS** (monorepo),
**RabbitMQ** and the **Telegram Bot API**. It demonstrates reliable messaging:
idempotent publishing with publisher-confirms and retries, manual-ack consumption
with a delayed-retry queue and a dead-letter queue, and an independent Telegram
notification service.

## Architecture

```
                 HTTP POST /events
                        │
                        ▼
        ┌───────────────────────────┐
        │      Producer service      │   • mints UUID (idempotency)
        │   (REST + Swagger, :3000)  │   • JSON serialise
        └───────────────────────────┘   • publisher confirms + retries
                        │ publish (persistent)
                        ▼
              events.exchange (topic)
                        │  event.created
                        ▼
                  events.queue ──────────────┐ on error
        ┌───────────────────────────┐        │ (attempt < N)
        │      Consumer service      │        ▼
        │      (worker, :3001)       │   events.queue.retry  (TTL = retryDelay)
        │  • manual ack              │        │ TTL expires → dead-letter
        │  • idempotent processing   │◀───────┘ back to events.exchange
        │  • retry → DLQ             │
        └───────────────────────────┘   after N attempts → events.queue.dlq
                        │ publish NotificationMessage
                        ▼
            notifications.exchange (topic)
                        │  notification.send
                        ▼
              notifications.queue
        ┌───────────────────────────┐
        │    Notification service    │   • Telegram Bot API (sendMessage)
        │   (worker + REST, :3002)   │   • manual ack, retry → DLQ
        └───────────────────────────┘   • dry-run mode without a token
                        │
                        ▼
                   Telegram chat
```

Each service owns its RabbitMQ topology (exchanges/queues are asserted on
startup and re-asserted automatically on reconnect), so the order in which
services boot does not matter.

### Project layout (NestJS monorepo)

```
apps/
  producer/        REST API that publishes events
  consumer/        consumes events, processes them, emits notification commands
  notification/    consumes notification commands, delivers them to Telegram
libs/
  common/          shared building blocks (the "platform" layer)
    contracts/     message envelopes (EventMessage, NotificationMessage)
    config/        typed RabbitMQ topology/tuning from env
    rabbitmq/      shared auto-reconnecting connection + DI module
    idempotency/   IdempotencyStore abstraction + in-memory implementation
    utils/         exponential-backoff retry helper
```

The design follows SOLID / clean-architecture boundaries: domain logic
(`EventProcessorService`, `TelegramService`) is free of transport concerns;
RabbitMQ wiring lives behind injectable services; and cross-cutting abstractions
(`IdempotencyStore`) are depended upon as interfaces so the implementation can be
swapped (e.g. in-memory → Redis) without touching callers.

## Requirements coverage

| Requirement | Where |
| --- | --- |
| Producer: unique id (UUID) for idempotency | `event-publisher.service.ts` (`randomUUID`, set as `messageId`) |
| Producer: JSON serialisation | confirm channel created with `json: true` + `contentType: application/json` |
| Producer: publish confirmation | `amqp-connection-manager` confirm channel — `publish()` resolves only on broker ack |
| Producer: retries on transient errors | `retry()` backoff helper + connection-manager publish queue on reconnect |
| Consumer: manual / auto ack | manual ack (`noAck: false`) — original delivery acked only after safe handling |
| Consumer: reprocessing on error | delayed retry queue (TTL) with `x-retry-count` header, capped by `CONSUMER_MAX_RETRIES` |
| Consumer: log success/failure | structured `Logger` lines for processed / retried / DLQ'd messages |
| Telegram notification service | `notification` app → `TelegramService` (Bot API `sendMessage`) |
| NestJS modular architecture | monorepo `apps/*` + `libs/common`, feature modules per concern |
| Docker deployment | per-service multi-stage `Dockerfile` + `docker-compose.yml` |
| SOLID / clean architecture | interface-based idempotency, transport-free domain services |
| **Bonus:** Swagger | `/docs` on every service |
| **Bonus:** tests (Jest / e2e) | unit specs in `libs`/`apps`, e2e in `apps/producer/test` |

## Quick start (Docker — recommended)

```bash
cp .env.example .env        # optionally set TELEGRAM_BOT_TOKEN + chat id
docker compose up --build   # starts RabbitMQ + all three services
```

Then:

- Producer Swagger: http://localhost:3000/docs
- Consumer Swagger: http://localhost:3001/docs
- Notification Swagger: http://localhost:3002/docs
- RabbitMQ Management UI: http://localhost:15672 (guest / guest)

> Without a `TELEGRAM_BOT_TOKEN` the notifier runs in **dry-run** mode: messages
> are logged instead of sent, so the whole pipeline is verifiable with zero
> credentials.

### Try it end-to-end

```bash
# Publish an event
curl -X POST http://localhost:3000/events \
  -H 'Content-Type: application/json' \
  -d '{"type":"user.registered","payload":{"userId":42},"chatId":"<your-chat-id>"}'
```

Watch it flow through the system:

```bash
docker compose logs -f consumer notification
```

Exercise the **retry → DLQ** path with a poison message (the consumer simulates a
failure when the payload contains `"__fail": true`):

```bash
curl -X POST http://localhost:3000/events \
  -H 'Content-Type: application/json' \
  -d '{"type":"will.fail","payload":{"__fail":true}}'
# → 3 retries (5s apart), then parked in events.queue.dlq (see the RabbitMQ UI)
```

Smoke-test Telegram directly (bypassing RabbitMQ):

```bash
curl -X POST http://localhost:3002/notifications/test \
  -H 'Content-Type: application/json' \
  -d '{"text":"*Hello* from the bot","chatId":"<your-chat-id>"}'
```

## Telegram setup

1. Create a bot with [@BotFather](https://t.me/BotFather) and copy the token.
2. Start a chat with your bot (or add it to a group) and obtain the chat id
   (e.g. via [@userinfobot](https://t.me/userinfobot)).
3. Put both into `.env`:
   ```env
   TELEGRAM_BOT_TOKEN=123456:ABC-DEF...
   TELEGRAM_DEFAULT_CHAT_ID=123456789
   ```
4. `docker compose up --build` (or restart the `notification` service).

## Local development (without Docker)

Requires Node 20+. Start a broker first:

```bash
docker run -d --name rabbitmq -p 5672:5672 -p 15672:15672 rabbitmq:3.13-management
```

```bash
npm install
# point services at the local broker
export RABBITMQ_URL=amqp://guest:guest@localhost:5672
npm run start:producer       # :3000  (watch mode)
npm run start:consumer       # :3001
npm run start:notification   # :3002
```

## Tests

```bash
npm test          # unit tests (libs + apps)
npm run test:cov  # with coverage
npm run test:e2e  # producer HTTP e2e (no broker required — publisher is mocked)
```

## Configuration

All configuration is environment-driven (see [.env.example](.env.example)).
Highlights:

| Variable | Default | Purpose |
| --- | --- | --- |
| `RABBITMQ_URL` | `amqp://guest:guest@localhost:5672` | Broker connection string |
| `RABBITMQ_PREFETCH` | `10` | Consumer prefetch (in-flight messages) |
| `CONSUMER_MAX_RETRIES` | `3` | Retry attempts before DLQ |
| `CONSUMER_RETRY_DELAY_MS` | `5000` | Delay between retries (retry-queue TTL) |
| `PRODUCER_PUBLISH_RETRIES` | `5` | Publish retry attempts on transient errors |
| `TELEGRAM_BOT_TOKEN` | _(empty)_ | Bot token; empty ⇒ dry-run mode |
| `TELEGRAM_DEFAULT_CHAT_ID` | _(empty)_ | Fallback chat id |
| `LOG_LEVEL` | `log` | `error\|warn\|log\|debug\|verbose` |

## Reliability notes & production considerations

- **Idempotency** is enforced both on publish (stable UUID `messageId`) and on
  consume (`IdempotencyStore` dedup by id). The shipped store is in-memory; for a
  multi-replica deployment bind `IdempotencyStore` to a Redis/DB implementation
  so dedup survives restarts and is shared across replicas.
- **No message loss**: the original delivery is acked only after the message is
  processed, re-queued for retry, or parked in the DLQ.
- **Retries** use a TTL'd retry queue that dead-letters back to the main
  exchange — out-of-band waiting that does not block the consumer or hot-loop.
- **Graceful shutdown** is enabled (`enableShutdownHooks`) so channels and the
  connection close cleanly on SIGTERM.
