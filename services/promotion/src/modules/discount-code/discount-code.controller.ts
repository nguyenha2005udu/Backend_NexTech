import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DiscountCodeService } from './discount-code.service';
import {
  ListDiscountCodeDto,
  ValidateDiscountCodeDto,
} from './discount-code.dto';

// Chép nguyên từ be/src/users/discountcode/discountcode.controller.ts. Route public (gateway dòng 12).
@ApiTags('discount-codes')
@Controller('discount-codes')
export class DiscountCodeController {
  constructor(private readonly discountCodeService: DiscountCodeService) {}

  // GET /api/discount-codes
  @ApiOperation({
    summary: 'Danh sách mã giảm tiền hàng (order) đang dùng được',
  })
  @Get()
  listDiscountCodes(@Query() query: ListDiscountCodeDto) {
    return this.discountCodeService.listDiscountCodes(query);
  }

  // GET /api/discount-codes/freeship
  @ApiOperation({
    summary: 'Danh sách mã miễn phí vận chuyển (free_shipping) đang dùng được',
  })
  @Get('freeship')
  listFreeshipCodes(@Query() query: ListDiscountCodeDto) {
    return this.discountCodeService.listFreeshipCodes(query);
  }

  // POST /api/discount-codes/validate
  @ApiOperation({
    summary: 'Thử mã giảm giá, không trừ lượt (BR-02, BR-03)',
    description:
      'Giữ nguyên monolith: mã không dùng được vẫn trả 200 với is_valid = false và message nêu lý do ' +
      '(không tồn tại, vô hiệu hoá, hết hạn, hết lượt, chưa đạt giá trị tối thiểu, sai loại).',
  })
  @ApiOkResponse({ description: 'Kết quả kiểm tra, is_valid true hoặc false' })
  @Post('validate')
  @HttpCode(200)
  validate(@Body() dto: ValidateDiscountCodeDto) {
    return this.discountCodeService.validate(dto);
  }
}
