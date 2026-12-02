// B33 (NT.CATALOG Processing_Flow §3 v1.7). Thân hàm chép từ be/src/admin/product/product.admin.service.ts
// recalculateRating: AVG(rating) theo sản phẩm, làm tròn 1 chữ số, không còn đánh giá thì null.
// Nhận EntityManager để chạy được trong transaction của createReview; AdminProductService.recalculateRating
// gọi lại với manager mặc định.
import type { EntityManager } from 'typeorm';
import { Product } from '../../database/entities/product.entity';
import { ProductReview } from '../../database/entities/product-review.entity';

export async function recalculateProductRating(
  manager: EntityManager,
  productId: string,
): Promise<string | null> {
  const raw = await manager
    .createQueryBuilder(ProductReview, 'review')
    .select('AVG(review.rating)', 'avg')
    .where('review.product_id = :productId', { productId })
    .getRawOne<{ avg: string | null }>();

  const avg = raw?.avg;
  const rating =
    avg !== null && avg !== undefined ? Number(avg).toFixed(1) : null;
  await manager.update(Product, { id: productId }, { rating });
  return rating;
}
