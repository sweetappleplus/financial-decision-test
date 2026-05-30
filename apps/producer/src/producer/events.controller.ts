import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { EventPublisherService } from './event-publisher.service';
import { PublishEventDto } from './dto/publish-event.dto';
import { PublishEventResponseDto } from './dto/publish-event-response.dto';

@ApiTags('events')
@Controller('events')
export class EventsController {
  constructor(private readonly publisher: EventPublisherService) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Publish a domain event to RabbitMQ',
    description:
      'Validates the payload, mints a unique event id (UUID) for idempotency, ' +
      'serialises it to JSON and publishes it with publisher confirms and retries.',
  })
  @ApiBody({ type: PublishEventDto })
  @ApiResponse({
    status: HttpStatus.ACCEPTED,
    description: 'Event accepted and confirmed by the broker',
    type: PublishEventResponseDto,
  })
  @ApiResponse({ status: HttpStatus.BAD_REQUEST, description: 'Validation failed' })
  @ApiResponse({ status: HttpStatus.SERVICE_UNAVAILABLE, description: 'Broker unavailable' })
  async publish(@Body() dto: PublishEventDto): Promise<PublishEventResponseDto> {
    return this.publisher.publish(dto);
  }
}
