import { randomUUID } from 'node:crypto';
import { BusinessException } from '@nextech/service-kit';
import type { IdentityClient } from '../../clients/identity.client';
import type { OrderClient } from '../../clients/order.client';
import { Product } from '../../database/entities/product.entity';
import { ProductReview } from '../../database/entities/product-review.entity';
import { ProductSpec } from '../../database/entities/product-spec.entity';
import { Category } from '../../database/entities/category.entity';
import { Tag } from '../../database/entities/tag.entity';
import { countQueries, createTestDb, TestDb } from '../../test-helpers';
import { ProductService } from './product.service';

// POSTGRES THẬT — không mock DB (tdd-guide §5); order, identity là client giả (T3.2 chưa có).
//   npm run test:int -w services/catalog -- product.service
// BR-11 đồng thời: Component_Class_Design §6.

jest.setTimeout(30_000);

describe('ProductService.createReview (Postgres thật)', () => {
  let db: TestDb;
  let service: ProductService;
  const orders = { hasPurchased: jest.fn().mockResolvedValue(true) };
  const identity = {
    getUserSnapshot: jest
      .fn()
      .mockResolvedValue({ full_name: 'Nguyễn A', avatar_url: null }),
  };

  beforeAll(async () => {
    db = await createTestDb();
    service = new ProductService(
      db.ds.getRepository(Product),
      db.ds.getRepository(ProductReview),
      orders as unknown as OrderClient,
      identity as unknown as IdentityClient,
      db.ds,
    );
  });
  afterAll(async () => db?.cleanup());

  it('hai request cùng lúc, cùng người, cùng sản phẩm → một 201, một 403 NT-CAT-1007 (BR-11)', async () => {
    const p = await db.ds
      .getRepository(Product)
      .save({ name: 'Tai nghe', price: 1, stock_quantity: 1 } as Product);
    const userId = randomUUID();

    const results = await Promise.allSettled([
      service.createReview(p.id, userId, { rating: 5 }),
      service.createReview(p.id, userId, { rating: 4 }),
    ]);

    const failed = results.filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected',
    );
    expect(failed).toHaveLength(1);
    const err = failed[0].reason as BusinessException;
    expect(err.getStatus()).toBe(403);
    expect(err.code).toBe('NT-CAT-1007');
    const saved = await db.ds
      .getRepository(ProductReview)
      .findBy({ product_id: p.id, user_id: userId });
    expect(saved).toHaveLength(1);
    expect(saved[0].user_name).toBe('Nguyễn A');
  });

  // B33 (Processing_Flow §3 v1.7): tạo đánh giá tính lại products.rating
  const newProduct = () =>
    db.ds
      .getRepository(Product)
      .save({ name: 'Chuột', price: 1, stock_quantity: 1 } as Product);
  const ratingOf = async (id: string) =>
    (await db.ds.getRepository(Product).findOneByOrFail({ id })).rating;

  it('tạo đánh giá → products.rating = trung bình, làm tròn 1 chữ số (B33)', async () => {
    const p = await newProduct();

    await service.createReview(p.id, randomUUID(), { rating: 5 });
    expect(Number(await ratingOf(p.id))).toBe(5);

    await service.createReview(p.id, randomUUID(), { rating: 4 });
    await service.createReview(p.id, randomUUID(), { rating: 4 });
    expect(Number(await ratingOf(p.id))).toBe(4.3); // 13/3 = 4.33 → 4.3
  });

  it('hai người đánh giá cùng lúc → rating tính đủ cả hai (B33, khoá dòng sản phẩm)', async () => {
    for (let i = 0; i < 5; i++) {
      const p = await newProduct();
      await Promise.all([
        service.createReview(p.id, randomUUID(), { rating: 5 }),
        service.createReview(p.id, randomUUID(), { rating: 2 }),
      ]);
      expect(Number(await ratingOf(p.id))).toBe(3.5);
    }
  });

  it('số truy vấn tạo đánh giá = 6 (non-functional §1, ngưỡng ghi 6)', async () => {
    const p = await newProduct();
    const q = countQueries();
    try {
      await service.createReview(p.id, randomUUID(), { rating: 3 });
      expect(q.count).toBe(6);
    } finally {
      q.restore();
    }
  });
});

// B41, B42 (NT.CATALOG v1.8 API_Spec §1.1, §1.2; Processing_Flow §10). Schema riêng: chỉ có dữ liệu seed dưới đây.
describe('ProductService.findAll tìm, lọc + findSpecFacets (Postgres thật)', () => {
  let db: TestDb;
  let service: ProductService;

  const names = (r: { items: Array<{ name: string }> }) =>
    r.items.map((i) => i.name).sort();

  beforeAll(async () => {
    db = await createTestDb();
    service = new ProductService(
      db.ds.getRepository(Product),
      db.ds.getRepository(ProductReview),
      {} as OrderClient,
      {} as IdentityClient,
      db.ds,
    );
    const cat = async (name: string) =>
      (await db.ds.getRepository(Category).save({ name } as Category)).id;
    const phones = await cat('Điện thoại');
    const headphones = await cat('Tai nghe');
    const speakers = await cat('Loa');
    const laptops = await cat('Laptop');

    const product = async (
      name: string,
      category_id: string | null,
      specs: Array<[string, string, string | null]> = [],
      is_active = true,
    ) => {
      const p = await db.ds.getRepository(Product).save({
        name,
        category_id,
        price: 1000,
        stock_quantity: 1,
        is_active,
      } as Product);
      for (const [spec_key, spec_value, spec_unit] of specs) {
        await db.ds
          .getRepository(ProductSpec)
          .save({ product_id: p.id, spec_key, spec_value, spec_unit });
      }
    };
    await product('iPhone 17', phones);
    await product('Sony WH-1000XM6', headphones);
    await product('Sony SRS-XB100', speakers);
    await product('Pin dự phòng giảm 50%', null);
    await product('Laptop A', laptops, [
      ['RAM', '16GB DDR5', null],
      ['CPU', 'Intel Core i5 13420H (8 nhân)', null],
    ]);
    await product('Laptop B', laptops, [
      ['ram', '16', 'GB'],
      ['CPU', 'AMD Ryzen 5 7535HS', null],
    ]);
    await product('Laptop C', laptops, [
      ['RAM', '8GB', null],
      ['cpu', 'Apple M5 Pro', null],
    ]);
    await product('Laptop D', laptops, [['RAM', 'không rõ', null]]);
    await product(
      'Laptop tắt',
      laptops,
      [
        ['RAM', '32GB', null],
        ['CPU', 'Qualcomm Snapdragon X', null],
      ],
      false,
    );
  });
  afterAll(async () => db?.cleanup());

  it('search không dấu khớp tên danh mục có dấu (B41)', async () => {
    expect(names(await service.findAll({ search: 'dien thoai' }))).toEqual([
      'iPhone 17',
    ]);
    expect(names(await service.findAll({ search: 'ĐIỆN THOẠI' }))).toEqual([
      'iPhone 17',
    ]);
  });

  it('search nhiều từ: mọi từ khớp tên sản phẩm hoặc tên danh mục (B41)', async () => {
    expect(names(await service.findAll({ search: 'tai nghe sony' }))).toEqual([
      'Sony WH-1000XM6',
    ]);
    expect(names(await service.findAll({ search: 'sony' }))).toEqual([
      'Sony SRS-XB100',
      'Sony WH-1000XM6',
    ]);
  });

  it('search % khớp đúng ký tự %, không ra mọi sản phẩm (B41)', async () => {
    expect(names(await service.findAll({ search: '%' }))).toEqual([
      'Pin dự phòng giảm 50%',
    ]);
    expect(names(await service.findAll({ search: '_' }))).toEqual([]);
  });

  it('lọc ram theo dung lượng GB (B42)', async () => {
    expect(names(await service.findAll({ ram: '16' }))).toEqual([
      'Laptop A',
      'Laptop B',
    ]);
    expect(names(await service.findAll({ ram: '8,16' }))).toEqual([
      'Laptop A',
      'Laptop B',
      'Laptop C',
    ]);
  });

  it('lọc cpu theo hãng chip, không phân biệt hoa thường; kết hợp ram (B42)', async () => {
    expect(names(await service.findAll({ cpu: 'intel' }))).toEqual([
      'Laptop A',
    ]);
    expect(names(await service.findAll({ cpu: 'AMD,Apple' }))).toEqual([
      'Laptop B',
      'Laptop C',
    ]);
    expect(names(await service.findAll({ ram: '16', cpu: 'Apple' }))).toEqual(
      [],
    );
  });

  it('preferTags: khớp nhiều thẻ đứng trước, cắt trang sau khi xếp, không mất sản phẩm không có thẻ (T8.5)', async () => {
    const tag = (name: string) =>
      db.ds.getRepository(Tag).save({ name } as Tag);
    const student = await tag('Sinh viên');
    const cheap = await tag('giá rẻ');
    const office = await tag('văn phòng');
    const products = db.ds.getRepository(Product);
    const attach = async (name: string, tags: Tag[]) => {
      const p = await products.findOneByOrFail({ name });
      await products.save({ ...p, tags });
    };
    // Laptop D mới nhất nhưng không có thẻ ưu tiên
    await attach('Laptop A', [student, cheap]);
    await attach('Laptop B', [student, office]);
    await attach('Laptop D', [office]);

    const order = async (limit: number) =>
      (
        await service.findAll({ search: 'laptop', page: 1, limit }, [
          'sinh viên',
          'giá rẻ',
        ])
      ).items.map((i) => i.name);
    expect(await order(6)).toEqual([
      'Laptop A',
      'Laptop B',
      'Laptop D',
      'Laptop C',
    ]);
    expect(await order(2)).toEqual(['Laptop A', 'Laptop B']);

    // Thẻ trả về đủ, không bị cắt theo thẻ ưu tiên
    const b = (await service.findAll({ search: 'laptop b' }, ['sinh viên']))
      .items[0];
    expect([...b.tags].sort()).toEqual(['Sinh viên', 'văn phòng']);
  });

  it('search + ram + cpu ≤ 4 truy vấn (non-functional §1, đọc danh sách)', async () => {
    const q = countQueries();
    try {
      await service.findAll({ search: 'laptop', ram: '16', cpu: 'intel' });
      expect(q.count).toBeLessThanOrEqual(4);
    } finally {
      q.restore();
    }
  });

  it('findSpecFacets: chỉ sản phẩm đang bán, bỏ giá trị không tách được, 1 truy vấn (B42)', async () => {
    const q = countQueries();
    let res: Awaited<ReturnType<ProductService['findSpecFacets']>>;
    try {
      res = await service.findSpecFacets();
      expect(q.count).toBe(1);
    } finally {
      q.restore();
    }
    expect(res).toEqual({ ram: [8, 16], cpu: ['AMD', 'Apple', 'Intel'] });
  });
});
