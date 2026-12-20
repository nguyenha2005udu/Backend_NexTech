import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Controller, Get, Param, Put, Query, UseGuards } from '@nestjs/common';
import {
  CurrentUser,
  GatewayUserGuard,
  type GatewayUser,
} from '@nextech/service-kit';
import { QueryNotificationDto } from './notification.dto';
import { NotificationService } from './notification.service';

// Chép từ users/notification/notification.controller.ts của source cũ. Đổi guard: JwtAccessGuard → GatewayUserGuard.
@ApiTags('notifications')
@Controller('notifications')
@UseGuards(GatewayUserGuard)
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  // GET /api/notifications
  @ApiOperation({
    summary: 'Danh sách thông báo của người gọi, mới nhất trước',
  })
  @Get()
  findMine(
    @CurrentUser() user: GatewayUser,
    @Query() query: QueryNotificationDto,
  ) {
    return this.notificationService.findMine(user.sub, query);
  }

  // GET /api/notifications/unread-count
  // Đặt TRƯỚC các tuyến có tham số để 'unread-count' không bị nuốt thành :id.
  @ApiOperation({ summary: 'Số thông báo chưa đọc' })
  @Get('unread-count')
  unreadCount(@CurrentUser() user: GatewayUser) {
    return this.notificationService.unreadCount(user.sub);
  }

  // PUT /api/notifications/read-all
  @ApiOperation({ summary: 'Đánh dấu đã đọc tất cả thông báo của người gọi' })
  @Put('read-all')
  markAllRead(@CurrentUser() user: GatewayUser) {
    return this.notificationService.markAllRead(user.sub);
  }

  // PUT /api/notifications/:id/read
  @ApiOperation({
    summary: 'Đánh dấu đã đọc một thông báo (BR-17: chỉ thông báo của mình)',
  })
  @ApiResponse({
    status: 404,
    description:
      'NT-NTF-1001 không tìm thấy thông báo, hoặc thông báo không thuộc người gọi',
  })
  @Put(':id/read')
  markRead(@CurrentUser() user: GatewayUser, @Param('id') id: string) {
    return this.notificationService.markRead(user.sub, id);
  }
}
