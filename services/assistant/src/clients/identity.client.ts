import { Logger } from '@nestjs/common';
import type { ResilientHttpClient } from '@nextech/service-kit';

/** Item của `POST /internal/users/batch` (NT.IDENTITY API_Spec §2) */
export interface IdentityUserSummary {
  id: string;
  full_name: string | null;
  email: string;
  avatar_url: string | null;
}

// Client tới identity-service (NT.ASSISTANT_ADMIN API_Spec §4): tên người dùng cho màn quản trị,
// nhóm khách cho trợ lý (NT.ASSISTANT_CHAT API_Spec §5).
export class IdentityClient {
  private readonly logger = new Logger(IdentityClient.name);

  constructor(private readonly http: Pick<ResilientHttpClient, 'request'>) {}

  /** Chỉ đọc nên retry dù là POST. Lỗi truyền nguyên, bên gọi quyết định degraded. */
  getUsers(ids: string[]): Promise<{ items: IdentityUserSummary[] }> {
    return this.http.request({
      method: 'POST',
      path: '/internal/users/batch',
      body: { ids },
      retry: true,
    });
  }

  /**
   * `GET /internal/users/:id/profile`. Nhóm khách chỉ để gợi ý sát hơn: mọi lỗi trả null, trợ lý vẫn trả lời.
   * Không retry để không làm chậm câu trả lời.
   */
  async getUserSegment(id: string): Promise<string | null> {
    try {
      const profile = await this.http.request<{ user_segment?: string | null }>(
        {
          method: 'GET',
          path: `/internal/users/${encodeURIComponent(id)}/profile`,
          retry: false,
        },
      );
      return profile?.user_segment ?? null;
    } catch (err) {
      this.logger.warn(
        `Không lấy được nhóm khách của ${id} từ identity: ${(err as Error)?.message}`,
      );
      return null;
    }
  }
}
