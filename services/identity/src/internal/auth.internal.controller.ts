import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { InternalTokenGuard } from '@nextech/service-kit';
import { AuthService } from '../modules/auth/auth.service';
import { RefreshInternalDto } from './internal.dto';

// Gateway refresh hộ client (NT.IDENTITY API_Spec §2, NT.GATEWAY Processing_Flow §2).
// Không idempotent: gateway không retry. 401 / 403 → gateway xoá cookie; lỗi khác → gateway trả 503.
@Controller('internal/auth')
@UseGuards(InternalTokenGuard)
export class AuthInternalController {
  constructor(private readonly auth: AuthService) {}

  @ApiOperation({
    summary: 'Gateway nhờ cấp lại token khi access token hết hạn',
  })
  @ApiResponse({
    status: 401,
    description: 'NT-IDN-1001 refresh token không hợp lệ',
  })
  @ApiResponse({ status: 403, description: 'NT-IDN-1002 tài khoản đã bị khoá' })
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body() dto: RefreshInternalDto) {
    return this.auth.verifyAndRefresh(dto.refresh_token);
  }
}
