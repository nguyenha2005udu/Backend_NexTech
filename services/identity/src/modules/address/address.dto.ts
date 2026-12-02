// Chép từ be/src/users/address/address.dto.ts. Đổi: phone_number theo B44 (NT.IDENTITY v1.8 API_Spec §1.1)
import { Transform } from 'class-transformer';
import {
  IsString,
  IsOptional,
  IsBoolean,
  MaxLength,
  Matches,
} from 'class-validator';
import { PHONE_MESSAGE, stripSpaces, VN_PHONE } from '../profile/phone';

// ---------- POST /users/me/addresses ----------
export class CreateAddressDto {
  @IsString()
  @MaxLength(255)
  full_address: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  recipient_name?: string;

  // B44: bỏ khoảng trắng rồi kiểm số di động VN (profile/phone.ts)
  @IsOptional()
  @Transform(stripSpaces)
  @IsString()
  @Matches(VN_PHONE, { message: PHONE_MESSAGE })
  phone_number?: string;

  @IsOptional()
  @IsBoolean()
  is_default?: boolean;
}

// ---------- PUT /users/me/addresses/:id ----------
export class UpdateAddressDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  full_address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  recipient_name?: string;

  // B44: bỏ khoảng trắng rồi kiểm số di động VN (profile/phone.ts)
  @IsOptional()
  @Transform(stripSpaces)
  @IsString()
  @Matches(VN_PHONE, { message: PHONE_MESSAGE })
  phone_number?: string;

  @IsOptional()
  @IsBoolean()
  is_default?: boolean;
}
