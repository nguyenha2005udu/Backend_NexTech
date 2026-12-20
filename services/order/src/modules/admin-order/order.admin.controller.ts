import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
// Chép từ be/src/admin/order/order.admin.controller.ts. Đổi guard: JwtAccessGuard → GatewayUserGuard;
// RolesGuard, @Roles từ service-kit. Gateway đã chặn thô /api/admin/* (security-policy §4), service vẫn giữ.
import {
  Body,
  Controller,
  Get,
  Param,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { GatewayUserGuard, Roles, RolesGuard } from '@nextech/service-kit';
import { QueryAdminOrderDto, UpdateOrderStatusDto } from './order.admin.dto';
import { AdminOrderService } from './order.admin.service';

@ApiTags('admin/orders')
@Controller('admin/orders')
@UseGuards(GatewayUserGuard, RolesGuard)
@Roles('admin')
export class AdminOrderController {
  constructor(private readonly adminOrderService: AdminOrderService) {}

  // GET /api/admin/orders
  @ApiOperation({
    summary:
      'Danh sách đơn cho quản trị, lọc theo trạng thái, tìm theo tên khách',
  })
  @Get()
  findAll(@Query() query: QueryAdminOrderDto) {
    return this.adminOrderService.findAll(query);
  }

  // GET /api/admin/orders/:id
  @ApiOperation({
    summary: 'Chi tiết đơn cho quản trị, kèm payment và địa chỉ giao',
  })
  @ApiResponse({
    status: 404,
    description:
      'NT-ORD-1006 không tìm thấy đơn hàng, hoặc đơn không thuộc người gọi',
  })
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.adminOrderService.findOne(id);
  }

  // PUT /api/admin/orders/:id/status
  @ApiOperation({
    summary:
      'Admin đổi trạng thái: shipped, cancelled hoặc completed theo bảng chuyển (BR-06)',
  })
  @ApiResponse({
    status: 400,
    description:
      'NT-ORD-1007 không thể chuyển đơn từ trạng thái hiện tại sang trạng thái yêu cầu',
  })
  @ApiResponse({
    status: 404,
    description:
      'NT-ORD-1006 không tìm thấy đơn hàng, hoặc đơn không thuộc người gọi',
  })
  @ApiResponse({
    status: 409,
    description:
      'NT-ORD-1012 đơn đang được xử lý bởi thao tác khác (khoá đơn bận, BR-20)',
  })
  @Put(':id/status')
  updateStatus(@Param('id') id: string, @Body() dto: UpdateOrderStatusDto) {
    return this.adminOrderService.updateStatus(id, dto);
  }
}
