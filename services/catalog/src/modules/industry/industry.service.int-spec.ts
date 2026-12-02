import { Category } from '../../database/entities/category.entity';
import { Industry } from '../../database/entities/industry.entity';
import { Product } from '../../database/entities/product.entity';
import { createTestDb, TestDb } from '../../test-helpers';
import { IndustryService } from './industry.service';

// POSTGRES THẬT — B19 (sổ vấn đề): GET /api/industries/:id?include_products=true khi ngành không có
// danh mục nào đang bật thì categoryIds rỗng mà vẫn chạy `IN (:...categoryIds)`.
//   npm run test:int -w services/catalog -- industry.service

jest.setTimeout(30_000);

describe('IndustryService.findOne (Postgres thật)', () => {
  let db: TestDb;
  let service: IndustryService;

  beforeAll(async () => {
    db = await createTestDb();
    service = new IndustryService(
      db.ds.getRepository(Industry),
      db.ds.getRepository(Product),
    );
  });
  afterAll(async () => db?.cleanup());

  it('include_products=true, ngành chỉ có danh mục đã tắt → 200, danh sách rỗng (B19)', async () => {
    const industry = await db.ds
      .getRepository(Industry)
      .save({ name: 'Ngành trống', is_active: true } as Industry);
    await db.ds.getRepository(Category).save({
      name: 'Danh mục đã tắt',
      isActive: false,
      industry_id: industry.id,
    } as Category);

    const res = await service.findOne(industry.id, {
      include_products: true,
      page: 1,
      limit: 20,
    });

    expect(res).toMatchObject({
      id: industry.id,
      categories: [],
      pagination: { total: 0, page: 1, limit: 20, totalPages: 0 },
    });
  });

  it('include_products=true, ngành chưa có danh mục nào → 200, danh sách rỗng (B19)', async () => {
    const industry = await db.ds
      .getRepository(Industry)
      .save({ name: 'Ngành mới', is_active: true } as Industry);

    const res = await service.findOne(industry.id, {
      include_products: true,
      page: 1,
      limit: 20,
    });

    expect(res).toMatchObject({
      categories: [],
      pagination: { total: 0, totalPages: 0 },
    });
  });
});
