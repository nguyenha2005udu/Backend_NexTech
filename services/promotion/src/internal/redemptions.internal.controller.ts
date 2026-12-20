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
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { InternalTokenGuard } from '@nextech/service-kit';
import { RedeemDto } from '../modules/redemption/redeem.dto';
import { RedemptionService } from '../modules/redemption/redemption.service';

// API nội bộ cho order-service (NT.PROMOTION API_Spec §2). Không qua gateway, bắt buộc X-Internal-Token.
@Controller('internal/redemptions')
@UseGuards(InternalTokenGuard)
export class RedemptionsInternalController {
  constructor(private readonly redemptions: RedemptionService) {}

  // 201 khi vừa ghi nhận, 200 khi đã có (trả kết quả cũ)
  @ApiOperation({
    summary:
      'Ghi nhận dùng mã cho một đơn (bước saga), idempotent theo order_id',
  })
  @ApiResponse({ status: 201, description: 'Vừa ghi nhận, used_count tăng 1' })
  @ApiResponse({
    status: 200,
    description:
      'Đơn này đã ghi nhận trước đó, trả kết quả cũ, không trừ thêm lượt',
  })
  @ApiResponse({
    status: 400,
    description:
      'BR-02, BR-03: NT-PRM-1001 mã không tồn tại; NT-PRM-1002 dùng một mã cho cả hai ô; NT-PRM-1003 sai loại mã; ' +
      'NT-PRM-1004 mã bị vô hiệu hoá; NT-PRM-1005 hết hạn hoặc chưa hiệu lực; NT-PRM-1007 chưa đạt giá trị tối thiểu',
  })
  @ApiResponse({
    status: 409,
    description:
      'NT-PRM-1006 mã hết lượt (BR-02); NT-PRM-1008 lượt dùng của đơn này đã bị nhả (tombstone)',
  })
  @Post()
  async redeem(
    @Body() dto: RedeemDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { created, redemption } = await this.redemptions.redeem(dto);
    res.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return redemption;
  }

  @ApiOperation({ summary: 'Đọc lượt dùng mã của một đơn (đối soát saga)' })
  @ApiResponse({
    status: 404,
    description: 'NT-PRM-1009 không tìm thấy lượt dùng mã',
  })
  @Get(':orderId')
  get(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.redemptions.get(orderId);
  }

  // Luôn 200, idempotent
  @ApiOperation({
    summary:
      'Nhả lượt dùng mã (hoàn tác saga), luôn 200, idempotent; chưa có thì tạo tombstone released',
  })
  @Delete(':orderId')
  release(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.redemptions.release(orderId);
  }
}
