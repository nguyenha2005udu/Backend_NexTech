import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
// Chép từ be/src/admin/product/product.admin.controller.ts. Đổi guard: JwtAccessGuard → GatewayUserGuard;
// RolesGuard, @Roles từ service-kit. Gateway đã chặn thô /api/admin/* (security-policy §4), service vẫn giữ RolesGuard.
import {
  Body,
  Controller,
  Delete,
  FileTypeValidator,
  Get,
  MaxFileSizeValidator,
  Param,
  ParseFilePipe,
  Post,
  Put,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AdminProductService } from './product.admin.service';
import {
  CreateProductDto,
  CreateProductImageDto,
  CreateProductSpecDto,
  CreateProductTagDto,
  QueryAdminProductDto,
  UpdateProductDto,
  UpdateProductImageDto,
  UpdateProductSpecDto,
} from './product.admin.dto';
import { GatewayUserGuard, Roles, RolesGuard } from '@nextech/service-kit';

const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5MB

@ApiTags('admin/products')
@Controller('admin/products')
@UseGuards(GatewayUserGuard, RolesGuard)
@Roles('admin')
export class AdminProductController {
  constructor(private readonly adminProductService: AdminProductService) {}

  @ApiOperation({ summary: 'Danh sách sản phẩm cho quản trị' })
  @Get()
  findAll(@Query() query: QueryAdminProductDto) {
    return this.adminProductService.findAll(query);
  }

  // GET /api/admin/products/brands
  @ApiOperation({ summary: 'Thương hiệu cho quản trị' })
  @Get('brands')
  findAllBrands() {
    return this.adminProductService.findAllBrands();
  }

  // GET /api/admin/products/:id — chi tiết cả sản phẩm ngừng bán (B45, route 34).
  // Phải đứng sau 'brands' (Nest đăng ký route theo thứ tự khai báo).
  @ApiOperation({
    summary: 'Chi tiết sản phẩm để sửa, kể cả sản phẩm ngừng bán',
  })
  @ApiResponse({
    status: 404,
    description:
      'NT-CAT-1005 không tìm thấy sản phẩm, hoặc sản phẩm đã ngừng bán',
  })
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.adminProductService.findOne(id);
  }

  @ApiOperation({ summary: 'Tạo sản phẩm' })
  @ApiResponse({ status: 201, description: 'Đã tạo sản phẩm' })
  @Post()
  create(@Body() dto: CreateProductDto) {
    return this.adminProductService.create(dto);
  }

  @ApiOperation({
    summary:
      'Sửa sản phẩm, giá, tồn kho; giá giảm thì phát sự kiện price.alert qua outbox',
  })
  @ApiResponse({
    status: 404,
    description:
      'NT-CAT-1005 không tìm thấy sản phẩm, hoặc sản phẩm đã ngừng bán',
  })
  @Put(':id')
  update(@Param('id') id: string, @Body() dto: UpdateProductDto) {
    return this.adminProductService.update(id, dto);
  }

  @ApiOperation({ summary: 'Ẩn sản phẩm ngừng bán' })
  @ApiResponse({
    status: 404,
    description:
      'NT-CAT-1005 không tìm thấy sản phẩm, hoặc sản phẩm đã ngừng bán',
  })
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.adminProductService.remove(id);
  }

  // POST /api/admin/products/:id/images
  @ApiOperation({ summary: 'Thêm ảnh (multipart hoặc URL)' })
  @ApiResponse({
    status: 400,
    description: 'NT-CAT-1010 cần chọn file ảnh hoặc nhập URL ảnh',
  })
  @ApiResponse({
    status: 404,
    description:
      'NT-CAT-1005 không tìm thấy sản phẩm, hoặc sản phẩm đã ngừng bán',
  })
  @Post(':id/images')
  @UseInterceptors(FileInterceptor('file'))
  addImage(
    @Param('id') id: string,
    @UploadedFile(
      new ParseFilePipe({
        fileIsRequired: false,
        validators: [
          new MaxFileSizeValidator({ maxSize: MAX_IMAGE_SIZE }),
          new FileTypeValidator({ fileType: /(jpg|jpeg|png|webp|gif)$/ }),
        ],
      }),
    )
    file: Express.Multer.File | undefined,
    @Body() dto: CreateProductImageDto,
  ) {
    return this.adminProductService.addImage(id, file, dto);
  }

  // PUT /api/admin/products/:id/images/:image_id
  @ApiOperation({ summary: 'Sửa ảnh' })
  @ApiResponse({
    status: 404,
    description:
      'NT-CAT-1005 không tìm thấy sản phẩm, hoặc sản phẩm đã ngừng bán',
  })
  @Put(':id/images/:image_id')
  @UseInterceptors(FileInterceptor('file'))
  updateImage(
    @Param('id') id: string,
    @Param('image_id') imageId: string,
    @UploadedFile(
      new ParseFilePipe({
        fileIsRequired: false,
        validators: [
          new MaxFileSizeValidator({ maxSize: MAX_IMAGE_SIZE }),
          new FileTypeValidator({ fileType: /(jpg|jpeg|png|webp|gif)$/ }),
        ],
      }),
    )
    file: Express.Multer.File | undefined,
    @Body() dto: UpdateProductImageDto,
  ) {
    return this.adminProductService.updateImage(id, imageId, file, dto);
  }

  @ApiOperation({ summary: 'Xoá ảnh' })
  @ApiResponse({
    status: 404,
    description:
      'NT-CAT-1005 không tìm thấy sản phẩm, hoặc sản phẩm đã ngừng bán',
  })
  @Delete(':id/images/:image_id')
  removeImage(@Param('id') id: string, @Param('image_id') imageId: string) {
    return this.adminProductService.removeImage(id, imageId);
  }

  @ApiOperation({
    summary: 'Thêm thông số (spec_value ≤ 255, spec_unit ≤ 20 ký tự)',
  })
  @ApiResponse({
    status: 404,
    description:
      'NT-CAT-1005 không tìm thấy sản phẩm, hoặc sản phẩm đã ngừng bán',
  })
  @Post(':id/specs')
  addSpec(@Param('id') id: string, @Body() dto: CreateProductSpecDto) {
    return this.adminProductService.addSpec(id, dto);
  }

  @ApiOperation({ summary: 'Sửa thông số' })
  @ApiResponse({
    status: 404,
    description:
      'NT-CAT-1005 không tìm thấy sản phẩm, hoặc sản phẩm đã ngừng bán',
  })
  @Put(':id/specs/:spec_id')
  updateSpec(
    @Param('id') id: string,
    @Param('spec_id') specId: string,
    @Body() dto: UpdateProductSpecDto,
  ) {
    return this.adminProductService.updateSpec(id, specId, dto);
  }

  @ApiOperation({ summary: 'Xoá thông số' })
  @ApiResponse({
    status: 404,
    description:
      'NT-CAT-1005 không tìm thấy sản phẩm, hoặc sản phẩm đã ngừng bán',
  })
  @Delete(':id/specs/:spec_id')
  removeSpec(@Param('id') id: string, @Param('spec_id') specId: string) {
    return this.adminProductService.removeSpec(id, specId);
  }

  @ApiOperation({ summary: 'Gắn thẻ' })
  @ApiResponse({
    status: 404,
    description:
      'NT-CAT-1005 không tìm thấy sản phẩm, hoặc sản phẩm đã ngừng bán',
  })
  @Post(':id/tags')
  addTag(@Param('id') id: string, @Body() dto: CreateProductTagDto) {
    return this.adminProductService.addTag(id, dto);
  }

  @ApiOperation({ summary: 'Bỏ thẻ' })
  @ApiResponse({
    status: 404,
    description:
      'NT-CAT-1005 không tìm thấy sản phẩm, hoặc sản phẩm đã ngừng bán',
  })
  @Delete(':id/tags/:tag_id')
  removeTag(@Param('id') id: string, @Param('tag_id') tagId: string) {
    return this.adminProductService.removeTag(id, tagId);
  }
}
