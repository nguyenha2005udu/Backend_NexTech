import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
// Chép từ be/src/users/address/address.controller.ts. Đổi guard: JwtAccessGuard → GatewayUserGuard (gateway đã xác thực JWT)
import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  UseGuards,
} from '@nestjs/common';
import { AddressService } from './address.service';
import { CreateAddressDto, UpdateAddressDto } from './address.dto';
import { CurrentUser, GatewayUserGuard } from '@nextech/service-kit';
import type { GatewayUser } from '@nextech/service-kit';

@UseGuards(GatewayUserGuard)
@ApiTags('users/me/addresses')
@Controller('users/me/addresses')
export class AddressController {
  constructor(private addressService: AddressService) {}

  @ApiOperation({ summary: 'Sổ địa chỉ giao hàng của người gọi' })
  @Get()
  getMyAddresses(@CurrentUser() user: GatewayUser) {
    return this.addressService.getMyAddresses(user.sub);
  }

  @ApiOperation({ summary: 'Chi tiết một địa chỉ của người gọi' })
  @ApiResponse({
    status: 404,
    description:
      'NT-IDN-1004 không tìm thấy địa chỉ, hoặc địa chỉ không thuộc người gọi',
  })
  @Get(':id')
  getMyAddressById(@CurrentUser() user: GatewayUser, @Param('id') id: string) {
    return this.addressService.getMyAddressById(user.sub, id);
  }

  @ApiOperation({ summary: 'Thêm địa chỉ giao hàng' })
  @ApiResponse({ status: 201, description: 'Đã tạo địa chỉ thuộc người gọi' })
  @Post()
  createAddress(
    @CurrentUser() user: GatewayUser,
    @Body() dto: CreateAddressDto,
  ) {
    return this.addressService.createAddress(user.sub, dto);
  }

  @ApiOperation({ summary: 'Sửa địa chỉ' })
  @ApiResponse({
    status: 404,
    description:
      'NT-IDN-1004 không tìm thấy địa chỉ, hoặc địa chỉ không thuộc người gọi',
  })
  @Put(':id')
  updateAddress(
    @CurrentUser() user: GatewayUser,
    @Param('id') id: string,
    @Body() dto: UpdateAddressDto,
  ) {
    return this.addressService.updateAddress(user.sub, id, dto);
  }

  @ApiOperation({ summary: 'Đặt địa chỉ mặc định' })
  @ApiResponse({
    status: 404,
    description:
      'NT-IDN-1004 không tìm thấy địa chỉ, hoặc địa chỉ không thuộc người gọi',
  })
  @Put(':id/default')
  setDefaultAddress(@CurrentUser() user: GatewayUser, @Param('id') id: string) {
    return this.addressService.setDefaultAddress(user.sub, id);
  }

  @ApiOperation({ summary: 'Xoá địa chỉ' })
  @ApiResponse({
    status: 404,
    description:
      'NT-IDN-1004 không tìm thấy địa chỉ, hoặc địa chỉ không thuộc người gọi',
  })
  @Delete(':id')
  deleteAddress(@CurrentUser() user: GatewayUser, @Param('id') id: string) {
    return this.addressService.deleteAddress(user.sub, id);
  }
}
