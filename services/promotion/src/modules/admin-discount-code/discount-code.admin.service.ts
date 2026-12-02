import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BusinessException, GEN_ERROR } from '@nextech/service-kit';
import { DiscountCode } from '../../database/entities/discount-code.entity';
import { PRM_ERROR } from '../../errors';
import {
  CreateDiscountCodeDto,
  QueryDiscountCodeDto,
  UpdateDiscountCodeDto,
} from './discount-code.admin.dto';

// Chép từ be/src/admin/discountcode/discountcode.admin.service.ts.
// Đổi: NotFoundException → NT-PRM-1010, ConflictException → NT-PRM-1011 (giữ câu chữ).
// B26 (NT.PROMOTION v1.3 API_Spec §1.1): create, update gọi assertRules trước khi ghi.

/** Giá trị sẽ được lưu của các trường luật B26 (undefined = không gửi) */
interface RuleInput {
  discount_type?: string;
  discount_value?: number;
  valid_from?: Date | null;
  valid_until?: Date | null;
}

const invalid = (message: string) =>
  new BusinessException(
    HttpStatus.BAD_REQUEST,
    GEN_ERROR.INVALID_INPUT,
    message,
  );

@Injectable()
export class AdminDiscountCodeService {
  constructor(
    @InjectRepository(DiscountCode)
    private readonly discountRepo: Repository<DiscountCode>,
  ) {}

  /**
   * Mỗi luật chỉ chạy khi body có trường của luật đó, so bằng giá trị gửi lên hoặc giá trị đang lưu (current).
   * Mã lưu trước v1.3 (vd 150%) vẫn tạm dừng được bằng PUT { is_active: false }.
   */
  private assertRules(next: RuleInput, current?: DiscountCode): void {
    if (next.discount_type !== undefined || next.discount_value !== undefined) {
      const type = next.discount_type ?? current?.discount_type;
      // bigint từ pg là chuỗi (api-convention §8)
      const value = Number(next.discount_value ?? current?.discount_value);
      if (type === 'percent' && value > 100) {
        throw invalid('Phần trăm giảm không được vượt quá 100');
      }
    }
    if (next.valid_from !== undefined || next.valid_until !== undefined) {
      const from =
        next.valid_from !== undefined ? next.valid_from : current?.valid_from;
      const until =
        next.valid_until !== undefined
          ? next.valid_until
          : current?.valid_until;
      if (from && until && until < from) {
        throw invalid('Ngày kết thúc phải sau ngày bắt đầu');
      }
    }
  }

  private async findOrFail(id: string): Promise<DiscountCode> {
    const discount = await this.discountRepo.findOne({ where: { id } });
    if (!discount) {
      throw new BusinessException(
        HttpStatus.NOT_FOUND,
        PRM_ERROR.DISCOUNT_NOT_FOUND,
        'Không tìm thấy mã giảm giá',
      );
    }
    return discount;
  }

  private computeStatus(discount: DiscountCode): 'running' | 'paused' {
    if (!discount.is_active) return 'paused';

    const now = new Date();
    if (discount.valid_from && new Date(discount.valid_from) > now) {
      return 'paused';
    }
    if (discount.valid_until && new Date(discount.valid_until) < now) {
      return 'paused';
    }
    return 'running';
  }

  // GET /api/admin/discount-codes
  async findAll(query: QueryDiscountCodeDto) {
    const { search, category, isActive, status, page = 1, limit = 20 } = query;

    const qb = this.discountRepo.createQueryBuilder('d');

    if (search) {
      qb.andWhere('d.code ILIKE :search', { search: `%${search}%` });
    }

    if (category) {
      qb.andWhere('d.category = :category', { category });
    }

    if (isActive !== undefined) {
      qb.andWhere('d.is_active = :isActive', { isActive });
    }

    if (status === 'running') {
      qb.andWhere('d.is_active = true')
        .andWhere('(d.valid_from IS NULL OR d.valid_from <= NOW())')
        .andWhere('(d.valid_until IS NULL OR d.valid_until >= NOW())');
    } else if (status === 'paused') {
      qb.andWhere(
        '(d.is_active = false OR (d.valid_from IS NOT NULL AND d.valid_from > NOW()) OR (d.valid_until IS NOT NULL AND d.valid_until < NOW()))',
      );
    }

    qb.orderBy('d.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();

    return {
      items: items.map((d) => {
        const isLegacyFreeship =
          (d.discount_type as string) === 'free_shipping';
        return {
          id: d.id,
          code: d.code,
          description: d.description,
          category: isLegacyFreeship
            ? 'free_shipping'
            : (d.category ?? 'order'),
          discount_type: isLegacyFreeship
            ? 'fixed_amount'
            : (d.discount_type ?? 'percent'),
          discount_value: d.discount_value,
          min_order_value: d.min_order_value,
          max_discount: d.max_discount,
          usage_limit: d.usage_limit,
          used_count: d.used_count,
          valid_from: d.valid_from,
          valid_until: d.valid_until,
          is_active: d.is_active,
          status: this.computeStatus(d),
        };
      }),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  // POST /api/admin/discount-codes
  async create(dto: CreateDiscountCodeDto) {
    const existed = await this.discountRepo.findOne({
      where: { code: dto.code },
    });
    if (existed) {
      throw new BusinessException(
        HttpStatus.CONFLICT,
        PRM_ERROR.DISCOUNT_EXISTS,
        'Mã giảm giá đã tồn tại',
      );
    }

    // Cùng cách đổi ngày như lúc lưu ở dưới
    this.assertRules({
      discount_type: dto.discount_type,
      discount_value: dto.discount_value,
      valid_from: dto.valid_from ? new Date(dto.valid_from) : undefined,
      valid_until: dto.valid_until ? new Date(dto.valid_until) : undefined,
    });

    const discount = this.discountRepo.create({
      code: dto.code,
      description: dto.description ?? null,
      category: dto.category ?? 'order',
      discount_type: dto.discount_type,
      discount_value: dto.discount_value,
      min_order_value: dto.min_order_value ?? null,
      max_discount: dto.max_discount ?? null,
      usage_limit: dto.usage_limit ?? null,
      valid_from: dto.valid_from ? new Date(dto.valid_from) : undefined,
      valid_until: dto.valid_until ? new Date(dto.valid_until) : null,
      // Cho phép tạo mã ở trạng thái tắt sẵn; mặc định bật nếu FE không gửi.
      is_active: dto.is_active ?? undefined,
    });
    const saved = await this.discountRepo.save(discount);

    return {
      id: saved.id,
      code: saved.code,
      description: saved.description,
      category: saved.category,
      discount_type: saved.discount_type,
      discount_value: saved.discount_value,
      min_order_value: saved.min_order_value,
      max_discount: saved.max_discount,
      usage_limit: saved.usage_limit,
      valid_from: saved.valid_from,
      valid_until: saved.valid_until,
      is_active: saved.is_active,
    };
  }

  // PUT /api/admin/discount-codes/:id
  async update(id: string, dto: UpdateDiscountCodeDto) {
    const discount = await this.findOrFail(id);

    // Cùng cách đổi ngày như lúc gán ở dưới (giữ be/: new Date(giá trị gửi lên))
    this.assertRules(
      {
        discount_type: dto.discount_type,
        discount_value: dto.discount_value,
        valid_from:
          dto.valid_from !== undefined ? new Date(dto.valid_from) : undefined,
        valid_until:
          dto.valid_until !== undefined ? new Date(dto.valid_until) : undefined,
      },
      discount,
    );

    if (dto.category !== undefined) discount.category = dto.category;
    if (dto.discount_type !== undefined)
      discount.discount_type = dto.discount_type;
    if (dto.discount_value !== undefined)
      discount.discount_value = dto.discount_value;
    if (dto.min_order_value !== undefined)
      discount.min_order_value = dto.min_order_value;
    if (dto.max_discount !== undefined)
      discount.max_discount = dto.max_discount;
    if (dto.description !== undefined) discount.description = dto.description;
    if (dto.usage_limit !== undefined) discount.usage_limit = dto.usage_limit;
    if (dto.valid_from !== undefined)
      discount.valid_from = new Date(dto.valid_from);
    if (dto.valid_until !== undefined)
      discount.valid_until = new Date(dto.valid_until);
    if (dto.is_active !== undefined) discount.is_active = dto.is_active;

    const saved = await this.discountRepo.save(discount);

    return {
      id: saved.id,
      category: saved.category,
      discount_type: saved.discount_type,
      discount_value: saved.discount_value,
      usage_limit: saved.usage_limit,
      valid_from: saved.valid_from,
      valid_until: saved.valid_until,
      is_active: saved.is_active,
    };
  }

  // DELETE /api/admin/discount-codes/:id
  async remove(id: string) {
    const discount = await this.findOrFail(id);
    discount.is_active = false;
    await this.discountRepo.save(discount);
    return { message: 'Đã vô hiệu hoá mã giảm giá' };
  }
}
