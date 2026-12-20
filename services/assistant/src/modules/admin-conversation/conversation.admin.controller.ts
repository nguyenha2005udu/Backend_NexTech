import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
// Chép từ source cũ admin/conversation/conversation.admin.controller.ts. Đổi guard: JwtAccessGuard →
// GatewayUserGuard; RolesGuard, @Roles từ service-kit. Gateway đã chặn /api/admin/*, service vẫn giữ.
import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { GatewayUserGuard, Roles, RolesGuard } from '@nextech/service-kit';
import { QueryConversationsAdminDto } from './conversation.admin.dto';
import { ConversationAdminService } from './conversation.admin.service';

@ApiTags('admin/conversations')
@Controller('admin/conversations')
@UseGuards(GatewayUserGuard, RolesGuard)
@Roles('admin')
export class ConversationAdminController {
  constructor(private readonly service: ConversationAdminService) {}

  // GET /api/admin/conversations
  @ApiOperation({
    summary:
      'Danh sách hội thoại cho quản trị, tên người dùng lấy qua identity batch',
  })
  @Get()
  findAll(@Query() query: QueryConversationsAdminDto) {
    return this.service.findAll(query);
  }

  // GET /api/admin/conversations/:id
  @ApiOperation({ summary: 'Chi tiết hội thoại cho quản trị' })
  @ApiResponse({
    status: 404,
    description: 'NT-AST-1001 không tìm thấy cuộc hội thoại',
  })
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOneDetail(id);
  }
}
