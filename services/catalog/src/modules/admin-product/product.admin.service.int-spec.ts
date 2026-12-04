import type { CloudinaryService } from '../../cloudinary/cloudinary.service';
import { Product } from '../../database/entities/product.entity';
import { ProductImage } from '../../database/entities/product-image.entity';
import { ProductReview } from '../../database/entities/product-review.entity';
import { ProductSpec } from '../../database/entities/product-spec.entity';
import { Tag } from '../../database/entities/tag.entity';
import { countQueries, createTestDb, TestDb } from '../../test-helpers';
import { AdminProductService } from './product.admin.service';

// POSTGRES THẬT — B45 (NT.CATALOG v1.9 route 34, §1.4; Component_Class_Design §6).
//   npm run test:int -w services/catalog -- product.admin
// Luồng web cần (M-4/M-5): tạo sản phẩm ngừng bán → thêm ảnh, thông số, tag → tải chi tiết để sửa.

jest.setTimeout(30_000);

describe('AdminProductService.findOne (Postgres thật)', () => {
  let db: TestDb;
  let service: AdminProductService;
  // Thêm ảnh bằng URL không gọi Cloudinary
  const cloudinary = {} as CloudinaryService;

  beforeAll(async () => {
    db = await createTestDb();
    service = new AdminProductService(
      db.ds.getRepository(Product),
      db.ds.getRepository(ProductImage),
      db.ds.getRepository(ProductSpec),
      db.ds.getRepository(Tag),
      db.ds.getRepository(ProductReview),
      cloudinary,
    );
  });
  afterAll(async () => db?.cleanup());

  it('sản phẩm ngừng bán: thêm ảnh, thông số, tag rồi tải chi tiết đủ dữ liệu; ≤ 3 truy vấn (B45)', async () => {
    const created = await service.create({
      name: 'Laptop Y',
      price: 20_000_000,
      stock_quantity: 3,
      is_active: false,
    });
    await service.addImage(created.id, undefined, {
      image_url: 'https://img/y.jpg',
      is_primary: true,
    });
    await service.addSpec(created.id, { spec_key: 'RAM', spec_value: '16GB' });
    await service.addTag(created.id, { tag: 'gaming' });

    const q = countQueries();
    const res = await service.findOne(created.id);
    const n = q.count;
    q.restore();

    expect(res).toMatchObject({
      id: created.id,
      name: 'Laptop Y',
      is_active: false,
      review_count: 0,
    });
    // Web cần id của ảnh, thông số, tag để gọi route 20–26
    expect(
      res.images.map((i) => [typeof i.id, i.image_url, i.is_primary]),
    ).toEqual([['string', 'https://img/y.jpg', true]]);
    expect(res.specs.map((s) => [typeof s.id, s.spec_key])).toEqual([
      ['string', 'RAM'],
    ]);
    expect(res.tags.map((t) => [typeof t.id, t.name])).toEqual([
      ['string', 'gaming'],
    ]);
    expect(n).toBeLessThanOrEqual(3);
  });

  it('không có sản phẩm → 404 NT-CAT-1005', async () => {
    await expect(
      service.findOne('00000000-0000-0000-0000-000000000000'),
    ).rejects.toMatchObject({ code: 'NT-CAT-1005' });
  });
});
