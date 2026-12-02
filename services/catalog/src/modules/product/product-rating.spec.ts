import type { EntityManager } from 'typeorm';
import { Product } from '../../database/entities/product.entity';
import { ProductReview } from '../../database/entities/product-review.entity';
import { recalculateProductRating } from './product-rating';

// B33 (NT.CATALOG Processing_Flow §3 v1.7): cách tính giữ be/ recalculateRating —
// AVG(rating) theo sản phẩm, làm tròn 1 chữ số, không còn đánh giá thì null. Chạy trên manager
// truyền vào để dùng được trong transaction của createReview.
function fakeManager(avg: string | null) {
  const qb = {
    select: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    getRawOne: jest.fn().mockResolvedValue({ avg }),
  };
  const manager = {
    createQueryBuilder: jest.fn().mockReturnValue(qb),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
  };
  return { manager, qb };
}

describe('recalculateProductRating', () => {
  it('tính AVG theo sản phẩm, làm tròn 1 chữ số, ghi vào products.rating', async () => {
    const { manager, qb } = fakeManager('4.6666666667');

    const res = await recalculateProductRating(
      manager as unknown as EntityManager,
      'p1',
    );

    expect(manager.createQueryBuilder).toHaveBeenCalledWith(
      ProductReview,
      'review',
    );
    expect(qb.select).toHaveBeenCalledWith('AVG(review.rating)', 'avg');
    expect(qb.where).toHaveBeenCalledWith('review.product_id = :productId', {
      productId: 'p1',
    });
    expect(manager.update).toHaveBeenCalledWith(
      Product,
      { id: 'p1' },
      { rating: '4.7' },
    );
    expect(res).toBe('4.7');
  });

  it('không còn đánh giá → rating null', async () => {
    const { manager } = fakeManager(null);

    const res = await recalculateProductRating(
      manager as unknown as EntityManager,
      'p1',
    );

    expect(manager.update).toHaveBeenCalledWith(
      Product,
      { id: 'p1' },
      { rating: null },
    );
    expect(res).toBeNull();
  });
});
