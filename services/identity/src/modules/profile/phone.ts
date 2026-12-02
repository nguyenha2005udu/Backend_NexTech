// B44 (NT.IDENTITY v1.8 API_Spec §1.1): be/ dùng /^[0-9+ ]{8,15}$/ ở 3 DTO (nhận "1234567890", "++++++++").
// Gom về một chỗ cho UpdateMeDto, CreateAddressDto, UpdateAddressDto.
import type { TransformFnParams } from 'class-transformer';

/** Số di động Việt Nam: 0 hoặc +84, đầu số 3/5/7/8/9, rồi 8 chữ số */
export const VN_PHONE = /^(0|\+84)(3|5|7|8|9)\d{8}$/;

/** Câu chữ giữ be/ */
export const PHONE_MESSAGE = 'Số điện thoại không hợp lệ';

/** Dùng với @Transform: bỏ mọi khoảng trắng; giá trị đã bỏ là giá trị được lưu (ValidationPipe transform: true) */
export const stripSpaces = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.replace(/\s+/g, '') : value;
