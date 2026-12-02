// Chép nguyên từ be/src/users/product/product.dto.ts
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

// GET /api/products
export class QueryProductDto {
  @IsOptional()
  @IsString()
  search?: string; // tìm theo tên sản phẩm

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  // Lọc theo hãng, vd: ?brand=Apple
  @IsOptional()
  @IsString()
  brand?: string;

  // Lọc theo tag, vd: ?tag=sinh vien
  @IsOptional()
  @IsString()
  tag?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxPrice?: number;

  // B42 (NT.CATALOG v1.8 API_Spec §1.1): dung lượng RAM (GB), vd ?ram=8,16
  @IsOptional()
  @IsString()
  @Matches(/^\d{1,4}(,\d{1,4}){0,9}$/, {
    message: 'ram phải là danh sách số GB cách nhau dấu phẩy, vd 8,16',
  })
  ram?: string;

  // B42: hãng chip, vd ?cpu=Intel,AMD (không phân biệt hoa thường)
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z]{2,20}(,[A-Za-z]{2,20}){0,9}$/, {
    message: 'cpu phải là danh sách hãng chip cách nhau dấu phẩy, vd Intel,AMD',
  })
  cpu?: string;

  @IsOptional()
  @IsIn(['price_asc', 'price_desc', 'rating_desc', 'newest'])
  sort?: 'price_asc' | 'price_desc' | 'rating_desc' | 'newest';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

// ---------- GET /api/products/:id/reviews ----------
export class QueryProductReviewDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

// ---------- POST /api/products/:id/reviews ----------
export class CreateProductReviewDto {
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(5)
  rating: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  content?: string;
}
