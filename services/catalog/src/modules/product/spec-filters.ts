// B42 (NT.CATALOG v1.8 API_Spec §1.1, §1.2; Processing_Flow §10): quy đổi thông số gõ tự do thành giá trị lọc.
// Dùng ở ProductService.findAll (EXISTS) và findSpecFacets. Biểu thức nhận alias bảng product_specs.

/** Dung lượng RAM (GB): số nguyên đứng đầu, ngay trước "GB". "16GB DDR5", "16" + "GB" → 16; không tách được → NULL */
export const ramGbSql = (s: string) =>
  `substring(upper(${s}.spec_value || COALESCE(${s}.spec_unit, '')) from '^\\s*(\\d+)\\s*GB')::int`;

/** Hãng CPU: từ đầu tiên của giá trị. "Intel Core i5 13420H" → "Intel" */
export const cpuBrandSql = (s: string) =>
  `split_part(btrim(${s}.spec_value), ' ', 1)`;

/** "8,16" → [8, 16]. DTO đã kiểm định dạng */
export const parseRamList = (csv: string): number[] =>
  csv.split(',').map(Number);

/** "Intel,AMD" → ["intel", "amd"] (so không phân biệt hoa thường) */
export const parseCpuList = (csv: string): string[] =>
  csv.split(',').map((v) => v.toLowerCase());
