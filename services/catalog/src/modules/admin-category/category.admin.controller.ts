import { ApiOperation, ApiTags } from '@nestjs/swagger';
// Chép từ be/src/admin/category/category.admin.controller.ts. Đổi guard: JwtAccessGuard → GatewayUserGuard;
// RolesGuard, @Roles từ service-kit.
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AdminCategoryService } from './category.admin.service';
import {
  CreateCategoryDto,
  UpdateCategoryDto,
  QueryCategoryDto,
} from './category.admin.dto';
import { GatewayUserGuard, Roles, RolesGuard } from '@nextech/service-kit';

@ApiTags('admin/categories')
@Controller('admin/categories')
@UseGuards(GatewayUserGuard, RolesGuard)
@Roles('admin')
export class AdminCategoryController {
  constructor(private readonly adminCategoryService: AdminCategoryService) {}

  @ApiOperation({ summary: 'Danh sách danh mục cho quản trị' })
  @Get()
  findAll(@Query() query: QueryCategoryDto) {
    return this.adminCategoryService.findAllForAdmin(query);
  }

  @ApiOperation({ summary: 'Chi tiết danh mục' })
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.adminCategoryService.findOneOrFail(id);
  }

  @ApiOperation({ summary: 'Tạo danh mục' })
  @Post()
  create(@Body() dto: CreateCategoryDto) {
    return this.adminCategoryService.create(dto);
  }

  @ApiOperation({ summary: 'Sửa danh mục' })
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateCategoryDto) {
    return this.adminCategoryService.update(id, dto);
  }

  // Xoá mềm
  @ApiOperation({ summary: 'Ẩn danh mục' })
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.adminCategoryService.remove(id);
  }

  // Xoá cứng khỏi DB
  @ApiOperation({ summary: 'Xoá hẳn danh mục' })
  @Delete(':id/hard')
  hardRemove(@Param('id') id: string) {
    return this.adminCategoryService.hardRemove(id);
  }
}
