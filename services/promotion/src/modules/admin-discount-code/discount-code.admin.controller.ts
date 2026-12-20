import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { GatewayUserGuard, Roles, RolesGuard } from '@nextech/service-kit';
import { AdminDiscountCodeService } from './discount-code.admin.service';
import {
  CreateDiscountCodeDto,
  QueryDiscountCodeDto,
  UpdateDiscountCodeDto,
} from './discount-code.admin.dto';

// Chép từ be/src/admin/discountcode/discountcode.admin.controller.ts.
// Đổi guard: JwtAccessGuard → GatewayUserGuard (tin X-User-* từ gateway, source-of-truth §2).
// Gateway đã chặn role ở dòng 13; RolesGuard giữ lại theo security-policy §4.
@ApiTags('admin/discount-codes')
@Controller('admin/discount-codes')
@UseGuards(GatewayUserGuard, RolesGuard)
@Roles('admin')
export class AdminDiscountCodeController {
  constructor(
    private readonly adminDiscountCodeService: AdminDiscountCodeService,
  ) {}

  @Get()
  findAll(@Query() query: QueryDiscountCodeDto) {
    return this.adminDiscountCodeService.findAll(query);
  }

  @ApiOperation({ summary: 'Tạo mã giảm giá' })
  @ApiResponse({
    status: 400,
    description:
      'NT-GEN-0001: phần trăm giảm vượt 100, hoặc ngày kết thúc trước ngày bắt đầu',
  })
  @ApiResponse({ status: 409, description: 'NT-PRM-1011 mã đã tồn tại' })
  @Post()
  create(@Body() dto: CreateDiscountCodeDto) {
    return this.adminDiscountCodeService.create(dto);
  }

  @ApiOperation({ summary: 'Sửa cấu hình mã giảm giá' })
  @ApiResponse({
    status: 404,
    description: 'NT-PRM-1010 không tìm thấy mã giảm giá',
  })
  @ApiResponse({
    status: 409,
    description: 'NT-PRM-1011 mã mới trùng mã đã có',
  })
  @Put(':id')
  update(@Param('id') id: string, @Body() dto: UpdateDiscountCodeDto) {
    return this.adminDiscountCodeService.update(id, dto);
  }

  @ApiOperation({
    summary: 'Vô hiệu hoá mã (không xoá, giữ lịch sử redemptions)',
  })
  @ApiResponse({
    status: 404,
    description: 'NT-PRM-1010 không tìm thấy mã giảm giá',
  })
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.adminDiscountCodeService.remove(id);
  }
}
