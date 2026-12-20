import { ApiOperation, ApiResponse } from '@nestjs/swagger';
// POST /api/orders — chép từ be/src/users/order/order.controller.ts checkout. Đổi guard: JwtAccessGuard →
// GatewayUserGuard. Thêm header Idempotency-Key và 202 khi saga chưa rõ kết quả (NT.CHECKOUT_SAGA
// API_Spec §1). PUT /orders/:id/cancel (T3.5) chép từ cùng controller, đổi guard. GET /orders* ở modules/order.
import {
  Body,
  Controller,
  Headers,
  Param,
  Post,
  Put,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  CurrentUser,
  GatewayUserGuard,
  type GatewayUser,
} from '@nextech/service-kit';
import type { Response } from 'express';
import { CreateOrderDto } from './checkout.dto';
import { CheckoutService } from './checkout.service';
import { OrderCancelService } from './order-cancel.service';

@Controller('orders')
@UseGuards(GatewayUserGuard)
export class CheckoutController {
  constructor(
    private readonly checkoutService: CheckoutService,
    private readonly orderCancel: OrderCancelService,
  ) {}

  // PUT /api/orders/:id/cancel → 200 { id, status, updated_at } (NT.CHECKOUT_SAGA API_Spec §2)
  @ApiOperation({
    summary:
      'Người mua huỷ đơn pending (BR-06), nhả kho và mã đúng một lần (BR-07)',
  })
  @ApiResponse({
    status: 400,
    description:
      'NT-ORD-1008 đơn đã được xử lý, không thể huỷ (chỉ huỷ được đơn pending, BR-06)',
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
  @Put(':id/cancel')
  cancel(@CurrentUser() user: GatewayUser, @Param('id') id: string) {
    return this.orderCancel.cancelByUser(user.sub, id);
  }

  // POST /api/orders → 201 (đơn pending) hoặc 202 (đơn processing, hỏi lại GET /api/orders/:id)
  @ApiOperation({
    summary: 'Đặt hàng từ giỏ: saga qua identity, catalog, promotion (UC-07)',
    description:
      'Header Idempotency-Key: gửi lại cùng khoá khi đơn processing hoặc đã thành công thì trả lại đơn cũ, không giữ kho thêm.',
  })
  @ApiResponse({
    status: 201,
    description:
      'Saga thành công, đơn pending: đã giữ kho, đã ghi nhận mã, đã xoá dòng giỏ, đã ghi outbox',
  })
  @ApiResponse({
    status: 202,
    description:
      'Chưa rõ kết quả (hết ngân sách 8 giây hoặc lời gọi ghi bị timeout). Đơn processing, hỏi lại GET /api/orders/{id}',
  })
  @ApiResponse({
    status: 400,
    description:
      'Lỗi nghiệp vụ, đã hoàn tác: NT-ORD-1001 giỏ trống; NT-ORD-1002 địa chỉ không hợp lệ; NT-ORD-1003 dòng giỏ đã chọn không còn; NT-ORD-1004 sản phẩm không khả dụng; NT-PRM-1001…1005, 1007 mã không dùng được (BR-02, BR-03)',
  })
  @ApiResponse({
    status: 409,
    description:
      'NT-CAT-1001 không đủ hàng (BR-01); NT-CAT-1002 sản phẩm không khả dụng; NT-PRM-1006 mã hết lượt (BR-02); NT-ORD-1009 đơn khác của cùng giỏ đang xử lý',
  })
  @ApiResponse({
    status: 503,
    description:
      'NT-GEN-0503 service phụ thuộc lỗi, chắc chắn chưa làm gì hoặc đã hoàn tác',
  })
  @ApiResponse({
    status: 504,
    description:
      'NT-GEN-0504 service phụ thuộc quá chậm ở bước kiểm tra đầu vào, chưa tạo đơn',
  })
  @Post()
  async checkout(
    @CurrentUser() user: GatewayUser,
    @Body() dto: CreateOrderDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const r = await this.checkoutService.checkout(
      user.sub,
      dto,
      idempotencyKey,
    );
    res.status(r.status);
    return r.body;
  }
}
