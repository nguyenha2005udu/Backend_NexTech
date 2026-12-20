import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { InternalTokenGuard } from '@nextech/service-kit';
import { UsersBatchDto } from './internal.dto';
import { UsersInternalService } from './users.internal.service';

// API nội bộ cho order, catalog, notification, assistant (NT.IDENTITY API_Spec §2).
// Không qua gateway, bắt buộc X-Internal-Token.
@Controller('internal')
@UseGuards(InternalTokenGuard)
export class UsersInternalController {
  constructor(private readonly users: UsersInternalService) {}

  @ApiOperation({ summary: 'Thông tin người dùng (notification lấy email)' })
  @ApiResponse({
    status: 404,
    description: 'NT-IDN-1003 không tìm thấy người dùng',
  })
  @Get('users/:id')
  getUser(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.getUser(id);
  }

  @ApiOperation({
    summary: 'Order kiểm tra địa chỉ thuộc người mua trước khi đặt hàng',
  })
  @ApiResponse({
    status: 404,
    description: 'NT-IDN-1004 địa chỉ không có hoặc không thuộc người dùng',
  })
  @Get('users/:userId/addresses/:addressId')
  getAddress(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Param('addressId', ParseUUIDPipe) addressId: string,
  ) {
    return this.users.getAddress(userId, addressId);
  }

  @ApiOperation({ summary: 'Hồ sơ và sở thích (assistant dùng làm ngữ cảnh)' })
  @ApiResponse({
    status: 404,
    description: 'NT-IDN-1003 không tìm thấy người dùng',
  })
  @Get('users/:id/profile')
  getProfile(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.getProfile(id);
  }

  // Chỉ đọc: bên gọi được retry dù là POST
  @ApiOperation({ summary: 'Lấy tên nhiều người dùng một lần (thay JOIN)' })
  @Post('users/batch')
  @HttpCode(200)
  getUsers(@Body() dto: UsersBatchDto) {
    return this.users.getUsers(dto.ids);
  }

  @ApiOperation({ summary: 'Số liệu người dùng cho thống kê tổng quan' })
  @Get('stats/users')
  stats() {
    return this.users.countUsers();
  }
}
