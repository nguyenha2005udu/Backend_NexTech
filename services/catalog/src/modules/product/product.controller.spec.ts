import 'reflect-metadata';
import { PATH_METADATA } from '@nestjs/common/constants';
import { ProductController } from './product.controller';
import type { ProductService } from './product.service';

// B42 (NT.CATALOG v1.8 route 33): GET /api/products/spec-facets phải khai báo trước GET /api/products/:id,
// nếu không Express khớp ":id" = "spec-facets" trước (Nest đăng ký route theo thứ tự method trong class).
describe('ProductController', () => {
  const routeOrder = () =>
    Object.getOwnPropertyNames(ProductController.prototype)
      .map((m) => {
        const handler = (
          ProductController.prototype as unknown as Record<string, unknown>
        )[m];
        return typeof handler === 'function'
          ? (Reflect.getMetadata(PATH_METADATA, handler) as string | undefined)
          : undefined;
      })
      .filter((p): p is string => p !== undefined);

  it('spec-facets đứng trước :id', () => {
    const order = routeOrder();
    expect(order).toContain('spec-facets');
    expect(order.indexOf('spec-facets')).toBeLessThan(order.indexOf(':id'));
  });

  it('spec-facets gọi ProductService.findSpecFacets', async () => {
    const facets = { ram: [8], cpu: ['Intel'] };
    const service = {
      findSpecFacets: jest.fn().mockResolvedValue(facets),
    } as unknown as ProductService;
    await expect(new ProductController(service).findSpecFacets()).resolves.toBe(
      facets,
    );
  });
});
