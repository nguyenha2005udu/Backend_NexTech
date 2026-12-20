import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
// Chép từ be/src/admin/payment/payment.admin.controller.ts. Đổi guard: JwtAccessGuard → GatewayUserGuard;
// RolesGuard, @Roles từ service-kit. Gateway đã chặn thô /api/admin/* (security-policy §4), service vẫn giữ.
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { GatewayUserGuard, Roles, RolesGuard } from '@nextech/service-kit';
import {
  ConfirmCodPaymentDto,
  QueryAdminPaymentDto,
} from './payment.admin.dto';
import { AdminPaymentService } from './payment.admin.service';

@ApiTags('admin/payments')
@Controller('admin/payments')
@UseGuards(GatewayUserGuard, RolesGuard)
@Roles('admin')
export class AdminPaymentController {
  constructor(private readonly adminPaymentService: AdminPaymentService) {}

  // GET /api/admin/payments
  @ApiOperation({
    summary:
      'Nhật ký giao dịch, lọc theo phương thức, trạng thái, needs_refund',
  })
  @Get()
  findAll(@Query() query: QueryAdminPaymentDto) {
    return this.adminPaymentService.findAll(query);
  }

  // GET /api/admin/payments/:id
  @ApiOperation({ summary: 'Chi tiết giao dịch kèm lịch sử tiền về' })
  @ApiResponse({
    status: 404,
    description:
      'NT-PAY-1001 không tìm thấy đơn hàng hoặc giao dịch thanh toán',
  })
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.adminPaymentService.findOne(id);
  }

  // POST /api/admin/payments/:id/confirm-cod. Giữ @Body như be/: ValidationPipe (forbidNonWhitelisted) chặn
  // body có trường lạ bằng 400
  @ApiOperation({
    summary:
      'Admin xác nhận đã thu tiền COD; giao dịch và đơn đổi trong một transaction',
  })
  @ApiResponse({
    status: 400,
    description:
      'NT-PAY-1008 chỉ áp dụng cho giao dịch COD; NT-PAY-1009 giao dịch không ở trạng thái cho phép',
  })
  @ApiResponse({
    status: 404,
    description:
      'NT-PAY-1001 không tìm thấy đơn hàng hoặc giao dịch thanh toán',
  })
  @Post(':id/confirm-cod')
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- chỉ để ValidationPipe kiểm body
  confirmCod(@Param('id') id: string, @Body() _dto: ConfirmCodPaymentDto) {
    return this.adminPaymentService.confirmCod(id);
  }
}
