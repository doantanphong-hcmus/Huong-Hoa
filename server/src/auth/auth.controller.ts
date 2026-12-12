import { Body, Controller, Get, Headers, Post } from '@nestjs/common';
import type {
  ChangePasswordDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
} from './auth.dto.js';
import { AuthService } from './auth.service.js';
import { extractBearerToken, familyIdFrom } from './bearer-token.js';

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  register(@Body() body: RegisterDto) {
    return this.authService.register(body);
  }

  @Post('login')
  login(@Body() body: LoginDto) {
    return this.authService.login(body);
  }

  @Post('refresh')
  refresh(
    @Body() body: RefreshTokenDto,
    @Headers('x-family-id') familyId?: string,
  ) {
    return this.authService.refresh(body.refresh_token, familyIdFrom(familyId));
  }

  @Get('session')
  getSession(
    @Headers('authorization') authorization?: string,
    @Headers('x-family-id') familyId?: string,
  ) {
    return this.authService.getSessionUser(
      extractBearerToken(authorization),
      familyIdFrom(familyId),
    );
  }

  @Get('families')
  families(@Headers('authorization') authorization?: string) {
    return this.authService.families(extractBearerToken(authorization));
  }

  @Post('password')
  changePassword(
    @Body() body: ChangePasswordDto,
    @Headers('authorization') authorization?: string,
  ) {
    return this.authService.changePassword(
      extractBearerToken(authorization),
      body,
    );
  }

  @Post('logout')
  logout(@Headers('authorization') authorization?: string) {
    const token = extractBearerToken(authorization);
    return this.authService.logout(token);
  }
}
