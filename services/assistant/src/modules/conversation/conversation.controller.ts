import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
// Chép từ source cũ users/conversation/conversation.controller.ts. Đổi guard: JwtAccessGuard →
// GatewayUserGuard; OptionalJwtAccessGuard → OptionalGatewayUserGuard. Cookie tách sang guest-cookie.ts.
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  CurrentUser,
  GatewayUserGuard,
  OptionalGatewayUserGuard,
  type GatewayUser,
} from '@nextech/service-kit';
import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import {
  CreateConversationDto,
  QueryMessagesDto,
  SendMessageDto,
} from './conversation.dto';
import { ConversationService } from './conversation.service';
import {
  clearGuestCookie,
  issueGuestCookie,
  readGuestId,
} from './guest-cookie';

@ApiTags('conversations')
@Controller('conversations')
export class ConversationController {
  constructor(private readonly conversationService: ConversationService) {}

  // POST /api/conversations — khách được tạo phiên; chưa có cookie guest_id thì cấp
  @UseGuards(OptionalGatewayUserGuard)
  @ApiOperation({
    summary: 'Tạo phiên hội thoại; khách được cấp cookie guest_id',
  })
  @ApiResponse({ status: 201, description: 'Đã tạo phiên' })
  @Post()
  create(
    @CurrentUser() user: GatewayUser | undefined,
    @Body() dto: CreateConversationDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const userId = user?.sub ?? null;
    let guestId: string | null = null;
    if (!userId) {
      guestId = readGuestId(req) ?? randomUUID();
      issueGuestCookie(res, guestId);
    }
    return this.conversationService.create(userId, guestId, dto);
  }

  // GET /api/conversations — "của tôi", bắt buộc đăng nhập
  @UseGuards(GatewayUserGuard)
  @ApiOperation({ summary: 'Danh sách phiên của người dùng đã đăng nhập' })
  @Get()
  findMine(@CurrentUser() user: GatewayUser) {
    return this.conversationService.findMine(user.sub);
  }

  // POST /api/conversations/claim — gán phiên khách của thiết bị này cho tài khoản, rồi xoá cookie (BR-15)
  @UseGuards(GatewayUserGuard)
  @ApiOperation({
    summary:
      'Gán các phiên khách của thiết bị (cookie guest_id) sang tài khoản vừa đăng nhập',
  })
  @ApiResponse({ status: 200, description: 'Số phiên đã gán' })
  @Post('claim')
  @HttpCode(200)
  async claim(
    @CurrentUser() user: GatewayUser,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.conversationService.claim(
      user.sub,
      readGuestId(req),
    );
    clearGuestCookie(res);
    return result;
  }

  // GET /api/conversations/:id
  @UseGuards(OptionalGatewayUserGuard)
  @ApiOperation({ summary: 'Chi tiết phiên kèm tin nhắn' })
  @ApiResponse({
    status: 403,
    description:
      'NT-AST-1002 không có quyền truy cập cuộc hội thoại này (BR-14: khách chỉ xem phiên của thiết bị mình, người dùng chỉ xem phiên của mình)',
  })
  @ApiResponse({
    status: 404,
    description: 'NT-AST-1001 không tìm thấy cuộc hội thoại',
  })
  @Get(':id')
  findOne(
    @CurrentUser() user: GatewayUser | undefined,
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    return this.conversationService.findOne(
      id,
      user?.sub ?? null,
      readGuestId(req),
    );
  }

  // POST /api/conversations/:id/messages — trả tin nhắn của trợ lý, 201
  @UseGuards(OptionalGatewayUserGuard)
  @ApiOperation({
    summary:
      'Gửi câu hỏi cho trợ lý; lưu câu hỏi và câu trả lời kèm sản phẩm gợi ý',
  })
  @ApiResponse({ status: 201, description: 'Câu trả lời của trợ lý' })
  @ApiResponse({
    status: 403,
    description:
      'NT-AST-1002 không có quyền truy cập cuộc hội thoại này (BR-14: khách chỉ xem phiên của thiết bị mình, người dùng chỉ xem phiên của mình)',
  })
  @ApiResponse({
    status: 404,
    description: 'NT-AST-1001 không tìm thấy cuộc hội thoại',
  })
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
  @Post(':id/messages')
  sendMessage(
    @CurrentUser() user: GatewayUser | undefined,
    @Param('id') id: string,
    @Body() dto: SendMessageDto,
    @Req() req: Request,
  ) {
    return this.conversationService.sendMessage(
      id,
      user?.sub ?? null,
      readGuestId(req),
      dto,
    );
  }

  // GET /api/conversations/:id/messages
  @UseGuards(OptionalGatewayUserGuard)
  @ApiOperation({ summary: 'Danh sách tin nhắn của phiên' })
  @ApiResponse({
    status: 403,
    description:
      'NT-AST-1002 không có quyền truy cập cuộc hội thoại này (BR-14: khách chỉ xem phiên của thiết bị mình, người dùng chỉ xem phiên của mình)',
  })
  @ApiResponse({
    status: 404,
    description: 'NT-AST-1001 không tìm thấy cuộc hội thoại',
  })
  @Get(':id/messages')
  getMessages(
    @CurrentUser() user: GatewayUser | undefined,
    @Param('id') id: string,
    @Query() query: QueryMessagesDto,
    @Req() req: Request,
  ) {
    return this.conversationService.getMessages(
      id,
      user?.sub ?? null,
      readGuestId(req),
      query,
    );
  }
}
