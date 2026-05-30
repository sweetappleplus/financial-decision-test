import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { RabbitMQConnectionService } from '@app/common';
import { AppModule } from '../src/app.module';
import { EventPublisherService } from '../src/producer/event-publisher.service';

describe('Producer (e2e)', () => {
  let app: INestApplication;
  const publish = jest.fn();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      // Avoid a real broker connection / channel during the HTTP test.
      .overrideProvider(EventPublisherService)
      .useValue({ publish })
      .overrideProvider(RabbitMQConnectionService)
      .useValue({ createChannel: jest.fn(), onModuleInit: jest.fn(), onModuleDestroy: jest.fn() })
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();
  });

  afterAll(async () => app?.close());

  it('GET /health → 200', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok', service: 'producer' });
  });

  it('POST /events with a valid body → 202 and returns the publish result', async () => {
    publish.mockResolvedValueOnce({
      id: 'generated-uuid',
      type: 'user.registered',
      occurredAt: '2026-01-01T00:00:00.000Z',
      correlationId: 'corr-1',
      published: true,
    });

    const res = await request(app.getHttpServer())
      .post('/events')
      .send({ type: 'user.registered', payload: { userId: 1 } })
      .expect(202);

    expect(res.body).toMatchObject({ id: 'generated-uuid', published: true });
    expect(publish).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'user.registered', payload: { userId: 1 } }),
    );
  });

  it('POST /events with a missing type → 400', async () => {
    await request(app.getHttpServer())
      .post('/events')
      .send({ payload: { userId: 1 } })
      .expect(400);
  });

  it('POST /events rejects unknown properties → 400', async () => {
    await request(app.getHttpServer())
      .post('/events')
      .send({ type: 't', payload: {}, hacker: true })
      .expect(400);
  });
});
