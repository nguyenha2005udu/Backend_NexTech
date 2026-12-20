import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
// Chép GET từ be/src/users/order/order.controller.ts. Đổi guard: JwtAccessGuard → GatewayUserGuard.
// POST /orders (checkout, T3.3), PUT /orders/:id/cancel (T3.5): cùng đường dẫn, ở modules/checkout.
// PUT /orders/:id/confirm-received: mới, be/ không có (sổ B47, NT.ORDER v1.11 route 13).
import { Controller, Get, Param, Put, Query, UseGuards } from '@nestjs/common';
import {
  CurrentUser,
  GatewayUserGuard,
  type GatewayUser,
} from '@nextech/service-kit';
import { QueryOrderDto } from './order.dto';
import { OrderReceiveService } from './order-receive.service';
import { OrderService } from './order.service';

@ApiTags('orders')
@Controller('orders')
@UseGuards(GatewayUserGuard)
export class OrderController {
  constructor(
    private readonly orderService: OrderService,
    private readonly orderReceive: OrderReceiveService,
  ) {}

  // GET /api/orders
  @ApiOperation({ summary: 'Danh sách đơn của người gọi (đọc snapshot)' })
  @Get()
  findMine(@CurrentUser() user: GatewayUser, @Query() query: QueryOrderDto) {
    return this.orderService.findMine(user.sub, query);
  }

  // GET /api/orders/:id
  @ApiOperation({
    summary:
      'Chi tiết đơn: snapshot sản phẩm, giá, địa chỉ, trạng thái, payment rút gọn; failure khi failed',
  })
  @ApiResponse({
    status: 404,
    description:
      'NT-ORD-1006 không tìm thấy đơn hàng, hoặc đơn không thuộc người gọi',
  })
  @Get(':id')
  findOneMine(@CurrentUser() user: GatewayUser, @Param('id') id: string) {
    return this.orderService.findOneMine(user.sub, id);
  }

  // PUT /api/orders/:id/confirm-received → 200 { id, status: 'completed', updated_at }
  @ApiOperation({
    summary:
      'Người mua xác nhận đã nhận hàng: shipped → completed; đơn COD ghi nhận thu tiền cùng transaction',
  })
  @ApiResponse({
    status: 400,
    description:
      'NT-ORD-1007 không thể chuyển trạng thái (chỉ từ shipped, BR-06)',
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
  @Put(':id/confirm-received')
  confirmReceived(@CurrentUser() user: GatewayUser, @Param('id') id: string) {
    return this.orderReceive.confirmReceived(user.sub, id);
  }
}
