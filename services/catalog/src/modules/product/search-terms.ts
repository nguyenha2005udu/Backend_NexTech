// B41 (NT.CATALOG v1.8 API_Spec §1.1, Processing_Flow §10): be/ ghép `%${search}%` cả cụm, không thoát ký tự.
// Tách theo khoảng trắng, tối đa 5 từ (chặn chuỗi dài sinh nhiều điều kiện), thoát \ % _ rồi bọc %…%.
// Postgres LIKE/ILIKE mặc định ESCAPE '\' nên ký tự đã thoát khớp đúng chính nó.
export const MAX_SEARCH_TERMS = 5;

export function toLikeTerms(raw: string): string[] {
  return raw
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, MAX_SEARCH_TERMS)
    .map((t) => `%${t.replace(/[\\%_]/g, '\\$&')}%`);
}
