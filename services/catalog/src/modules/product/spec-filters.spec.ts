import { parseCpuList, parseRamList } from './spec-filters';

// B42: biểu thức SQL kiểm ở product.service.int-spec.ts (Postgres thật); ở đây chỉ kiểm phần đổi tham số
describe('spec-filters', () => {
  it('parseRamList: "8,16" → [8, 16]', () => {
    expect(parseRamList('8,16')).toEqual([8, 16]);
  });

  it('parseCpuList: đổi chữ thường để so không phân biệt hoa thường', () => {
    expect(parseCpuList('Intel,AMD')).toEqual(['intel', 'amd']);
  });
});
