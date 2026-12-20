import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
// Chép từ source cũ users/chat/chat.controller.ts. Public ở gateway (dòng 23, rate limit AI),
// service vẫn bắt buộc X-Internal-Token qua OptionalGatewayUserGuard. Không lưu gì.
import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { OptionalGatewayUserGuard } from '@nextech/service-kit';
import { ChatDto } from './chat.dto';
import { ChatService } from './chat.service';

@ApiTags('chat')
@Controller('chat')
@UseGuards(OptionalGatewayUserGuard)
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  // POST /api/chat — 201 là mặc định của @Post() ở source cũ
  @ApiOperation({ summary: 'Hỏi trợ lý một câu, không lưu phiên' })
  @ApiResponse({ status: 201, description: 'Câu trả lời của trợ lý' })
  @ApiResponse({
    status: 429,
    description: 'NT-GW-0429 gọi quá nhanh (rate limit AI ở gateway)',
  })
  @ApiResponse({
    status: 503,
    description:
      'NT-AST-1003 trợ lý AI chưa sẵn sàng; NT-AST-1004 AI tạm thời không phản hồi được (BR-16); NT-AST-1006 chưa tra cứu được sản phẩm (BR-13)',
  })
  @ApiResponse({
    status: 504,
    description:
      'NT-AST-1005 trợ lý AI phản hồi quá lâu (hết ngân sách thời gian, BR-16)',
  })
  @Post()
  chat(@Body() dto: ChatDto) {
    return this.chatService.chat(dto);
  }
}
