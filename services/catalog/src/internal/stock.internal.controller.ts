import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { InternalTokenGuard } from '@nextech/service-kit';
import { ReserveStockDto } from '../modules/stock/stock-reservation.dto';
import { StockReservationService } from '../modules/stock/stock-reservation.service';

// Giữ / nhả kho cho saga của order-service (NT.CATALOG API_Spec §2). Không qua gateway, bắt buộc X-Internal-Token.
@Controller('internal/stock-reservations')
@UseGuards(InternalTokenGuard)
export class StockInternalController {
  constructor(private readonly stock: StockReservationService) {}

  // 201 khi vừa giữ, 200 khi đã giữ từ trước (không trừ thêm)
  @ApiOperation({
    summary:
      'Giữ kho cho một đơn (bước saga, BR-01): UPDATE có điều kiện, idempotent theo order_id',
  })
  @ApiResponse({ status: 201, description: 'Vừa giữ kho, tồn khả dụng đã trừ' })
  @ApiResponse({
    status: 200,
    description: 'Đơn này đã giữ trước đó, trả kết quả cũ, không trừ lần hai',
  })
  @ApiResponse({
    status: 409,
    description:
      'BR-01: NT-CAT-1001 không đủ hàng; NT-CAT-1002 sản phẩm không khả dụng; NT-CAT-1003 phiếu giữ kho của đơn đã bị nhả (tombstone)',
  })
  @Post()
  async reserve(
    @Body() dto: ReserveStockDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { created, reservation } = await this.stock.reserve(
      dto.order_id,
      dto.items,
    );
    res.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return reservation;
  }

  @ApiOperation({ summary: 'Đọc phiếu giữ kho của một đơn (đối soát saga)' })
  @ApiResponse({
    status: 404,
    description: 'NT-CAT-1004 không tìm thấy phiếu giữ kho',
  })
  @Get(':orderId')
  get(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.stock.get(orderId);
  }

  // Luôn 200, idempotent
  @ApiOperation({
    summary:
      'Nhả kho (hoàn tác saga, huỷ đơn): luôn 200, idempotent; chưa có thì tạo tombstone released',
  })
  @Delete(':orderId')
  release(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.stock.release(orderId);
  }
}
