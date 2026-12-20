import { ApiOperation } from '@nestjs/swagger';
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { InternalTokenGuard } from '@nextech/service-kit';
import { PurchaseCheckQueryDto } from './purchases.internal.dto';
import { PurchasesInternalService } from './purchases.internal.service';

// API nội bộ, không qua gateway, bắt buộc X-Internal-Token (security-policy §3). Bên gọi: catalog.
@Controller('internal/purchases')
@UseGuards(InternalTokenGuard)
export class PurchasesInternalController {
  constructor(private readonly purchases: PurchasesInternalService) {}

  // GET /internal/purchases/check?user_id=&product_id=
  @ApiOperation({
    summary:
      'Catalog hỏi người dùng đã mua sản phẩm chưa (đơn paid, shipped, completed) để cho đánh giá (BR-11)',
  })
  @Get('check')
  check(@Query() query: PurchaseCheckQueryDto) {
    return this.purchases.hasPurchased(query.user_id, query.product_id);
  }
}
