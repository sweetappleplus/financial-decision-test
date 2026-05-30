import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsObject, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * Inbound REST payload. Note we deliberately do NOT accept the event `id` from
 * the client — the producer mints a server-side UUID so idempotency cannot be
 * spoofed or accidentally collided by callers.
 */
export class PublishEventDto {
  @ApiProperty({
    description: 'Domain event type',
    example: 'user.registered',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  type!: string;

  @ApiProperty({
    description: 'Arbitrary JSON-serialisable domain payload',
    example: { userId: 42, email: 'jane@example.com' },
    type: 'object',
    additionalProperties: true,
  })
  @IsObject()
  payload!: Record<string, unknown>;

  @ApiPropertyOptional({
    description: 'Correlation id to trace the flow across services',
    example: '7f3c1d2e-9b4a-4c8e-9f1a-2b3c4d5e6f70',
  })
  @IsOptional()
  @IsString()
  correlationId?: string;

  @ApiPropertyOptional({
    description: 'Telegram chat id the resulting notification should target',
    example: '123456789',
  })
  @IsOptional()
  @IsString()
  chatId?: string;
}
