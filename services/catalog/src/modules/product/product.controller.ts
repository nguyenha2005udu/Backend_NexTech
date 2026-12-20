import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
// Chép từ be/src/users/product/product.controller.ts. Đổi guard: JwtAccessGuard → GatewayUserGuard
// (gateway đã xác thực JWT); `req.user.sub` → `@CurrentUser() user.sub` (cùng shape).
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, GatewayUserGuard } from '@nextech/service-kit';
import type { GatewayUser } from '@nextech/service-kit';
import { ProductService } from './product.service';
import {
  CreateProductReviewDto,
  QueryProductDto,
  QueryProductReviewDto,
} from './product.dto';

@ApiTags('products')
@Controller('products')
export class ProductController {
  constructor(private readonly productService: ProductService) {}

  // GET /api/products - tìm kiếm/lọc sản phẩm (category, brand, giá, tag...)
  @ApiOperation({
    summary:
      'Danh sách sản phẩm: phân trang, sắp xếp, tìm bỏ dấu, lọc danh mục, giá, ngành, RAM, CPU',
  })
  @ApiResponse({
    status: 400,
    description: 'NT-GEN-0001 tham số lọc sai định dạng (ví dụ ram, cpu)',
  })
  @Get()
  findAll(@Query() query: QueryProductDto) {
    return this.productService.findAll(query);
  }

  // GET /api/products/brands - danh sách hãng đang có sản phẩm (phục vụ filter UI)
  @ApiOperation({ summary: 'Danh sách thương hiệu' })
  @Get('brands')
  findAllBrands() {
    return this.productService.findAllBrands();
  }

  // GET /api/products/spec-facets - giá trị bộ lọc RAM, CPU (B42, NT.CATALOG v1.8 route 33).
  // Phải đứng trước ':id' (Nest đăng ký route theo thứ tự khai báo).
  @ApiOperation({ summary: 'Giá trị cho bộ lọc RAM, CPU' })
  @Get('spec-facets')
  findSpecFacets() {
    return this.productService.findSpecFacets();
  }

  // GET /api/products/:id - chi tiết sản phẩm
  @ApiOperation({
    summary: 'Chi tiết sản phẩm: ảnh, thông số, giá, tồn khả dụng',
  })
  @ApiResponse({
    status: 404,
    description:
      'NT-CAT-1005 không tìm thấy sản phẩm, hoặc sản phẩm đã ngừng bán',
  })
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.productService.findOne(id);
  }

  // GET /api/products/:id/specs - thông số kỹ thuật
  @ApiOperation({ summary: 'Thông số kỹ thuật của sản phẩm' })
  @ApiResponse({
    status: 404,
    description:
      'NT-CAT-1005 không tìm thấy sản phẩm, hoặc sản phẩm đã ngừng bán',
  })
  @Get(':id/specs')
  findSpecs(@Param('id') id: string) {
    return this.productService.findSpecs(id);
  }

  // GET /api/products/:id/reviews - danh sách đánh giá (phân trang)
  @ApiOperation({
    summary: 'Danh sách đánh giá, tên người đánh giá đọc từ snapshot',
  })
  @ApiResponse({
    status: 404,
    description:
      'NT-CAT-1005 không tìm thấy sản phẩm, hoặc sản phẩm đã ngừng bán',
  })
  @Get(':id/reviews')
  findReviews(@Param('id') id: string, @Query() query: QueryProductReviewDto) {
    return this.productService.findReviews(id, query);
  }

  // POST /api/products/:id/reviews - viết đánh giá (yêu cầu đăng nhập + đã mua hàng)
  @ApiOperation({
    summary:
      'Viết đánh giá sản phẩm đã mua (BR-11); catalog hỏi order lịch sử mua',
  })
  @ApiResponse({
    status: 201,
    description: 'Đã tạo đánh giá, tính lại điểm trung bình',
  })
  @ApiResponse({
    status: 403,
    description:
      'BR-11: NT-CAT-1006 chưa mua sản phẩm (đơn paid, shipped hoặc completed); NT-CAT-1007 đã đánh giá rồi',
  })
  @ApiResponse({
    status: 404,
    description:
      'NT-CAT-1005 không tìm thấy sản phẩm, hoặc sản phẩm đã ngừng bán',
  })
  @ApiResponse({
    status: 503,
    description: 'NT-GEN-0503 không hỏi được order-service để xác nhận đã mua',
  })
  @Post(':id/reviews')
  @UseGuards(GatewayUserGuard)
  createReview(
    @Param('id') id: string,
    @Body() dto: CreateProductReviewDto,
    @CurrentUser() user: GatewayUser,
  ) {
    return this.productService.createReview(id, user.sub, dto);
  }
}
