import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
// Chép từ be/src/users/pricealert/pricealert.controller.ts. Đổi guard: JwtAccessGuard → GatewayUserGuard
// (gateway đã xác thực JWT, dòng 9 routes.ts mức `user`); `user.sub` giữ nguyên shape.
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  CurrentUser,
  GatewayUserGuard,
  type GatewayUser,
} from '@nextech/service-kit';
import { CreatePriceAlertDto } from './price-alert.dto';
import { PriceAlertService } from './price-alert.service';

@ApiTags('price-alerts')
@Controller('price-alerts')
@UseGuards(GatewayUserGuard)
export class PriceAlertController {
  constructor(private readonly priceAlertService: PriceAlertService) {}

  // GET /api/price-alerts
  @ApiOperation({ summary: 'Danh sách theo dõi giá của người gọi' })
  @Get()
  findMine(@CurrentUser() user: GatewayUser) {
    return this.priceAlertService.findMine(user.sub);
  }

  // POST /api/price-alerts
  @ApiOperation({ summary: 'Đăng ký theo dõi giá (BR-12)' })
  @ApiResponse({ status: 201, description: 'Đã tạo theo dõi giá active' })
  @ApiResponse({
    status: 400,
    description:
      'NT-GEN-0001 giá mong muốn không phải số nguyên ≥ 1, hoặc không thấp hơn giá hiện tại',
  })
  @ApiResponse({
    status: 404,
    description:
      'NT-CAT-1005 không tìm thấy sản phẩm, hoặc sản phẩm đã ngừng bán',
  })
  @ApiResponse({
    status: 409,
    description: 'NT-CAT-1008 đang theo dõi giá sản phẩm này rồi (BR-12)',
  })
  @Post()
  create(@CurrentUser() user: GatewayUser, @Body() dto: CreatePriceAlertDto) {
    return this.priceAlertService.create(user.sub, dto);
  }

  // DELETE /api/price-alerts/:id — như be/, không ParseUUIDPipe
  @ApiOperation({ summary: 'Huỷ theo dõi giá' })
  @ApiResponse({
    status: 404,
    description:
      'NT-CAT-1009 không tìm thấy theo dõi giá, hoặc không thuộc người gọi',
  })
  @Delete(':id')
  remove(@CurrentUser() user: GatewayUser, @Param('id') id: string) {
    return this.priceAlertService.remove(user.sub, id);
  }
}
