// Chép từ be/src/users/pricealert/pricealert.dto.ts. Đổi: target_price số nguyên ≥ 1 (be/ @IsNumber @Min(0)
// nhận 0, 1.5) — B43, NT.CATALOG v1.8 API_Spec §1.3.
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsUUID, Min } from 'class-validator';

// POST /api/price-alerts
export class CreatePriceAlertDto {
  @IsUUID()
  product_id: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  target_price: number;

  @IsOptional()
  @IsIn(['app', 'email', 'sms'])
  notify_channel?: 'app' | 'email' | 'sms' = 'app';
}
