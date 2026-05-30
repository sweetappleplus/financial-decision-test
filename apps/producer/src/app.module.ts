import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RabbitMQModule, rabbitmqConfig } from '@app/common';
import { ProducerModule } from './producer/producer.module';
import { HealthController } from './health/health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [rabbitmqConfig] }),
    RabbitMQModule.forRoot(),
    ProducerModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
