import type { Facets } from '../../clients/catalog.client';

// Chép nguyên từ source cũ users/chat/chat.service.ts: mô tả công cụ và hướng dẫn hệ thống.
// Đổi tên cửa hàng "AI Shop" → "NexTech", thêm đoạn nhóm khách hàng (NT.ASSISTANT_CHAT API_Spec §4).

// Khai báo công cụ (định dạng OpenAI tools) để model tự gọi khi cần tra sản phẩm thật.
export const SEARCH_PRODUCTS_TOOL = {
  type: 'function',
  function: {
    name: 'search_products',
    description:
      'Tìm sản phẩm trong cửa hàng theo từ khoá tên, hãng, hoặc khoảng giá. Dùng khi khách hỏi về sản phẩm, nhu cầu, hoặc giá.',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description:
            'Từ khoá khớp TÊN sản phẩm — dùng cho tên/dòng máy cụ thể, ví dụ: "MacBook Air", "Galaxy S24". KHÔNG đặt loại sản phẩm chung chung ("đồng hồ", "laptop") vào đây — loại sản phẩm thì dùng tham số category.',
        },
        category: {
          type: 'string',
          description:
            'Tên danh mục, phải là MỘT trong các danh mục liệt kê ở hướng dẫn hệ thống, ví dụ: "Đồng hồ", "Laptop". Dùng khi khách hỏi theo loại sản phẩm.',
        },
        brand: { type: 'string', description: 'Hãng, ví dụ: "Dell", "Asus"' },
        minPrice: { type: 'number', description: 'Giá tối thiểu (VNĐ)' },
        maxPrice: { type: 'number', description: 'Giá tối đa (VNĐ)' },
        needs: {
          type: 'array',
          items: { type: 'string' },
          description:
            'Nhu cầu khách NÓI RÕ, để xếp sản phẩm hợp hơn lên trước. Chọn trong: "sinh viên", "học tập", "văn phòng", "gaming", "đồ họa", "hiệu năng", "mỏng nhẹ", "pin trâu", "màn lớn", "giải trí", "camera đẹp", "chống ồn", "thể thao", "giá rẻ", "giá tốt", "cao cấp". Khách chưa nói nhu cầu thì bỏ trống.',
        },
      },
    },
  },
} as const;

// Mã nhóm khách do web lưu vào `user_segment` (NexTech_Web: src/entities/user/segment.ts).
// `user_segment` là chuỗi người dùng tự gửi được: chỉ nhận đúng các mã này, KHÔNG chèn giá trị thô vào hướng dẫn.
const SEGMENT_HINTS = new Map([
  [
    'freshman',
    'tân sinh viên đại học. Nghiêng về thiết bị phục vụ học tập, giá phải chăng, bền, dễ dùng; giải thích đơn giản.',
  ],
  [
    'senior_hardware',
    'sinh viên năm cuối / nhà phát triển phần cứng. Nghiêng về cấu hình mạnh, linh kiện, khả năng nâng cấp; có thể nói sâu về thông số.',
  ],
  [
    'general',
    'người tiêu dùng phổ thông. Nghiêng về sản phẩm dễ dùng, đáng tiền cho nhu cầu hằng ngày; hạn chế thuật ngữ kỹ thuật.',
  ],
]);

// Thẻ sản phẩm hợp từng nhóm, cùng bộ với trang chủ web (NexTech_Web: USER_SEGMENT_TAGS).
// Dùng để xếp hạng kết quả khi khách chưa nói rõ nhu cầu.
const SEGMENT_TAGS = new Map([
  ['freshman', ['sinh viên', 'học tập', 'giá rẻ']],
  ['senior_hardware', ['hiệu năng', 'rtx', 'đồ họa']],
  ['general', ['giá tốt', 'giải trí', 'phổ thông']],
]);

export const segmentTags = (segment: string | null): string[] =>
  (segment && SEGMENT_TAGS.get(segment)) || [];

// Gửi kèm ở lượt cuối, khi không còn công cụ. Thiếu câu này model vẫn muốn tra tiếp và in lời gọi công cụ ra chữ.
export const FINAL_ANSWER_INSTRUCTION =
  '[Hệ thống] Đã hết lượt tra cứu. Hãy trả lời khách ngay bằng tiếng Việt, chỉ dựa trên kết quả đã tra ở trên. ' +
  'Không gọi công cụ, không viết thẻ hay mã. Không có sản phẩm phù hợp thì nói thật và gợi ý khách đổi hãng hoặc khoảng giá.';

function segmentSection(segment: string | null): string {
  const hint = segment ? SEGMENT_HINTS.get(segment) : undefined;
  if (!hint) return '';
  return `
NHÓM KHÁCH HÀNG (khách tự chọn trong hồ sơ): ${hint}
- Chỉ dùng thông tin này làm gợi ý nền khi khách chưa nói rõ nhu cầu. Nhu cầu, ngân sách, hãng khách nêu trong hội thoại LUÔN được ưu tiên, kể cả khi khác với nhóm.
- KHÔNG tự đặt khoảng giá khi khách chưa nêu ngân sách.`;
}

export function buildSystemInstruction(
  { brands, categories }: Facets,
  segment: string | null = null,
): string {
  return `Bạn là trợ lý mua sắm của "NexTech" - cửa hàng bán đồ điện tử (laptop, điện thoại, đồng hồ thông minh, phụ kiện...).
Nhiệm vụ: tư vấn và gợi ý sản phẩm phù hợp nhu cầu của khách.
Các hãng đang có: ${brands.length ? brands.join(', ') : 'đang cập nhật'}.
Các danh mục đang có: ${categories.length ? categories.map((c) => c.name).join(', ') : 'đang cập nhật'}.
QUY TẮC:
- Khi khách hỏi về sản phẩm, nhu cầu, hoặc giá: LUÔN dùng công cụ search_products để tra sản phẩm THẬT rồi tư vấn dựa trên kết quả.
- Khách hỏi theo LOẠI sản phẩm (kể cả gõ tiếng Việt không dấu, vd "dong ho deo tay") thì truyền tham số category với đúng tên danh mục ở trên; query chỉ dành cho tên/dòng máy cụ thể.
- KHÔNG bịa ra sản phẩm không có trong kết quả tra cứu.
- Trả lời NGẮN GỌN, thân thiện, bằng tiếng Việt. Giá tính bằng VNĐ.
- Nếu không tìm thấy sản phẩm phù hợp, gợi ý khách thử từ khoá/khoảng giá khác.${segmentSection(segment)}`;
}
