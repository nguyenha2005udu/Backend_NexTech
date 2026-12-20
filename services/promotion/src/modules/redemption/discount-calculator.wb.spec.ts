import { calculate, DiscountRule } from './discount-calculator';

// Kiểm thử hộp trắng hàm calculate (dòng 19–30) — đường cơ sở, V(G) = 3.
// Nút CFG: 1 (dòng 21, D1), 2 (dòng 22–23, D2), 3 (dòng 24), 4 (dòng 27), 5 (dòng 29).
describe('calculate – kiểm thử hộp trắng (WB-V01 – WB-V04)', () => {
  const rule = (
    discount_type: DiscountRule['discount_type'],
    discount_value: number,
    max_discount: number | null = null,
  ): DiscountRule => ({ discount_type, discount_value, max_discount });

  it('WB-V01 – đường 1-4-5: fixed_amount 50.000, base 300.000 → 50.000', () => {
    expect(calculate(rule('fixed_amount', 50_000), 300_000)).toBe(50_000);
  });

  it('WB-V02 – đường 1-2-5: percent 10, max null, base 2.000.000 → 200.000', () => {
    expect(calculate(rule('percent', 10, null), 2_000_000)).toBe(200_000);
  });

  it('WB-V03 – đường 1-2-3-5: percent 10, max 300.000, base 4.000.000 → 300.000', () => {
    expect(calculate(rule('percent', 10, 300_000), 4_000_000)).toBe(300_000);
  });

  it('WB-V04 – biên dòng 29: fixed_amount 50.000, base 30.000 → 30.000', () => {
    expect(calculate(rule('fixed_amount', 50_000), 30_000)).toBe(30_000);
  });
});
