import { ApiOperation, ApiTags } from '@nestjs/swagger';
// Chép nguyên từ be/src/users/category/category.controller.ts (chỉ đổi đường dẫn entity)
import { Controller, Get, Param, Query } from '@nestjs/common';
import { CategoryService } from './category.service';
import { CategoryProductsQueryDto } from './category.dto';

@ApiTags('categories')
@Controller('categories')
export class CategoryController {
  constructor(private readonly categoryService: CategoryService) {}

  // GET /api/categories - danh sách danh mục đang hoạt động
  @ApiOperation({
    summary: 'Cây danh mục (Thiết bị, Linh kiện và danh mục con)',
  })
  @Get()
  findAll() {
    return this.categoryService.findAllActive();
  }

  // GET /api/categories/:id
  @ApiOperation({ summary: 'Chi tiết danh mục' })
  @Get(':id')
  findOne(@Param('id') id: string, @Query() query: CategoryProductsQueryDto) {
    return this.categoryService.findOneActive(id, query);
  }
}
