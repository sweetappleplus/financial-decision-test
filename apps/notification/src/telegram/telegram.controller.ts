import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { TelegramService } from './telegram.service';
import { SendTestMessageDto } from './dto/send-test-message.dto';

@ApiTags('notifications')
@Controller('notifications')
export class TelegramController {
  constructor(private readonly telegram: TelegramService) {}

  @Post('test')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Send a Telegram message directly (smoke test)',
    description: 'Bypasses RabbitMQ to verify the bot token / chat id configuration.',
  })
  @ApiResponse({ status: HttpStatus.OK, description: 'Message accepted for delivery' })
  async sendTest(@Body() dto: SendTestMessageDto): Promise<{ delivered: boolean }> {
    await this.telegram.sendMessage(dto.text, dto.chatId);
    return { delivered: true };
  }
}
