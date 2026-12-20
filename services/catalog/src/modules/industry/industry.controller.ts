import { ApiOperation, ApiTags } from '@nestjs/swagger';
// Chép nguyên từ be/src/users/industry/industry.controller.ts
import { Controller, Get, Param, Query } from '@nestjs/common';
import { IndustryService } from './industry.service';
import { IndustryQueryDto } from './industry.dto';

@ApiTags('industries')
@Controller('industries')
export class IndustryController {
  constructor(private readonly industryService: IndustryService) {}

  // GET /api/industries
  @ApiOperation({ summary: 'Danh sách ngành học / ngành hàng' })
  @Get()
  findAll() {
    return this.industryService.findAll();
  }

  // GET /api/industries/:id
  @ApiOperation({ summary: 'Chi tiết ngành' })
  @Get(':id')
  findOne(@Param('id') id: string, @Query() query: IndustryQueryDto) {
    return this.industryService.findOne(id, query);
  }
}
