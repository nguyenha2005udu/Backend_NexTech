import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
// Chép từ be/src/users/payment/payment.controller.ts. Đổi guard: JwtAccessGuard → GatewayUserGuard (tin X-User-*
// từ gateway), req.user.sub → @CurrentUser().
import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import {
  CurrentUser,
  GatewayUserGuard,
  type GatewayUser,
} from '@nextech/service-kit';
import { CreatePaymentDto } from './payment.dto';
import { PaymentService } from './payment.service';

@ApiTags('payments')
@Controller('payments')
@UseGuards(GatewayUserGuard)
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  // POST /api/payments
  @ApiOperation({
    summary:
      'Tạo thanh toán COD hoặc PayOS cho đơn pending (BR-08); payment failed được dùng lại, link PayOS còn hiệu lực được trả lại',
  })
  @ApiResponse({
    status: 201,
    description: 'Đã tạo giao dịch; PayOS kèm payment_url',
  })
  @ApiResponse({
    status: 400,
    description:
      'NT-PAY-1002 đơn không ở trạng thái pending; NT-PAY-1010 đơn đã hết hạn thanh toán (BR-19)',
  })
  @ApiResponse({
    status: 404,
    description:
      'NT-PAY-1001 không tìm thấy đơn hàng hoặc giao dịch thanh toán',
  })
  @ApiResponse({
    status: 409,
    description:
      'NT-PAY-1003 đơn đã có giao dịch còn hiệu lực, trừ khi tạo lại PayOS (BR-08); NT-ORD-1012 đơn đang được xử lý',
  })
  @ApiResponse({
    status: 503,
    description: 'NT-PAY-1006 lỗi tạo link thanh toán PayOS, đơn vẫn pending',
  })
  @Post()
  create(@Body() dto: CreatePaymentDto, @CurrentUser() user: GatewayUser) {
    return this.paymentService.create(user.sub, dto);
  }

  // GET /api/payments/:id/status
  @ApiOperation({
    summary: 'Trạng thái giao dịch; đang pending thì tự hỏi PayOS để đối soát',
  })
  @ApiResponse({
    status: 403,
    description: 'NT-PAY-1007 giao dịch không thuộc người gọi',
  })
  @ApiResponse({
    status: 404,
    description:
      'NT-PAY-1001 không tìm thấy đơn hàng hoặc giao dịch thanh toán',
  })
  @Get(':id/status')
  getStatus(@Param('id') id: string, @CurrentUser() user: GatewayUser) {
    return this.paymentService.getStatus(user.sub, id);
  }
}
