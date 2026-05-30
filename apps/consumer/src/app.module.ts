import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RabbitMQModule, rabbitmqConfig } from '@app/common';
import { ConsumerModule } from './consumer/consumer.module';
import { HealthController } from './health/health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [rabbitmqConfig] }),
    RabbitMQModule.forRoot(),
    ConsumerModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
