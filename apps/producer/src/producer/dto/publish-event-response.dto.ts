import { ApiProperty } from '@nestjs/swagger';

export class PublishEventResponseDto {
  @ApiProperty({
    description: 'Server-generated unique event id (UUID v4)',
    example: '3f2504e0-4f89-41d3-9a0c-0305e82c3301',
  })
  id!: string;

  @ApiProperty({ description: 'Whether the broker confirmed the publish', example: true })
  published!: boolean;

  @ApiProperty({ description: 'Event type that was published', example: 'user.registered' })
  type!: string;

  @ApiProperty({ description: 'ISO-8601 production timestamp' })
  occurredAt!: string;

  @ApiProperty({ description: 'Correlation id associated with the event' })
  correlationId!: string;
}
