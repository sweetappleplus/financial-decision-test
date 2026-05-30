import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MinLength } from 'class-validator';

export class SendTestMessageDto {
  @ApiProperty({ description: 'Message text (Markdown supported)', example: 'Hello from the bot!' })
  @IsString()
  @MinLength(1)
  text!: string;

  @ApiPropertyOptional({
    description: 'Target chat id; falls back to TELEGRAM_DEFAULT_CHAT_ID',
    example: '123456789',
  })
  @IsOptional()
  @IsString()
  chatId?: string;
}
