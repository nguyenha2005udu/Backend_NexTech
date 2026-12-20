import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
// Chép từ be/src/users/cart/cart.controller.ts. Đổi guard: JwtAccessGuard → GatewayUserGuard
// (gateway đã xác thực JWT, service tin X-User-* kèm X-Internal-Token — security-policy §2).
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import {
  CurrentUser,
  GatewayUserGuard,
  type GatewayUser,
} from '@nextech/service-kit';
import { AddCartItemDto, UpdateCartItemDto } from './cart.dto';
import { CartService } from './cart.service';

@ApiTags('cart')
@Controller('cart')
@UseGuards(GatewayUserGuard)
export class CartController {
  constructor(private readonly cartService: CartService) {}

  // GET /api/cart
  @ApiOperation({ summary: 'Xem giỏ hàng, giá và tồn lấy từ catalog lúc xem' })
  @ApiResponse({
    status: 200,
    description:
      'Giỏ hàng. Catalog lỗi thì vẫn trả giỏ, kèm degraded: true để giao diện báo giá chưa cập nhật',
  })
  @Get()
  getMyCart(@CurrentUser() user: GatewayUser) {
    return this.cartService.getMyCart(user.sub);
  }

  // POST /api/cart/items
  @ApiOperation({ summary: 'Thêm sản phẩm vào giỏ, kiểm tra tồn sớm' })
  @ApiResponse({ status: 201, description: 'Đã thêm hoặc cộng dồn dòng giỏ' })
  @ApiResponse({
    status: 400,
    description: 'NT-ORD-1005 số lượng vượt tồn khả dụng',
  })
  @ApiResponse({
    status: 404,
    description:
      'NT-ORD-1011 không tìm thấy sản phẩm, hoặc sản phẩm đã ngừng bán',
  })
  @ApiResponse({
    status: 503,
    description: 'NT-GEN-0503 catalog-service không sẵn sàng',
  })
  @Post('items')
  addItem(@CurrentUser() user: GatewayUser, @Body() dto: AddCartItemDto) {
    return this.cartService.addItem(user.sub, dto);
  }

  // PUT /api/cart/items/:id
  @ApiOperation({ summary: 'Đổi số lượng một dòng giỏ của người gọi' })
  @ApiResponse({
    status: 400,
    description: 'NT-ORD-1005 số lượng vượt tồn khả dụng',
  })
  @ApiResponse({
    status: 404,
    description:
      'NT-ORD-1010 không tìm thấy dòng giỏ của người gọi; NT-ORD-1011 không tìm thấy sản phẩm',
  })
  @ApiResponse({
    status: 503,
    description: 'NT-GEN-0503 catalog-service không sẵn sàng',
  })
  @Put('items/:id')
  updateItem(
    @CurrentUser() user: GatewayUser,
    @Param('id') id: string,
    @Body() dto: UpdateCartItemDto,
  ) {
    return this.cartService.updateItem(user.sub, id, dto);
  }

  // DELETE /api/cart/items/:id
  @ApiOperation({ summary: 'Xoá một dòng giỏ của người gọi' })
  @ApiResponse({
    status: 404,
    description: 'NT-ORD-1010 không tìm thấy dòng giỏ của người gọi',
  })
  @Delete('items/:id')
  removeItem(@CurrentUser() user: GatewayUser, @Param('id') id: string) {
    return this.cartService.removeItem(user.sub, id);
  }
}
