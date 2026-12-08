import { Body, Controller, Get, Headers, Post } from '@nestjs/common';
import type {
  ActivateDto,
  InvitationDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
} from './auth.dto.js';
import { AuthService } from './auth.service.js';
import { extractBearerToken } from './bearer-token.js';

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  register(@Body() body: RegisterDto) {
    return this.authService.register(body);
  }

  @Post('activate')
  activate(@Body() body: ActivateDto) {
    return this.authService.activate(body);
  }

  @Post('invitation')
  invitation(@Body() body: InvitationDto) {
    return this.authService.openInvitation(body);
  }

  @Post('login')
  login(@Body() body: LoginDto) {
    return this.authService.login(body);
  }

  @Post('refresh')
  refresh(@Body() body: RefreshTokenDto) {
    return this.authService.refresh(body.refresh_token);
  }

  @Get('session')
  getSession(@Headers('authorization') authorization?: string) {
    const token = extractBearerToken(authorization);
    return this.authService.getSessionUser(token);
  }

  @Post('logout')
  logout(@Headers('authorization') authorization?: string) {
    const token = extractBearerToken(authorization);
    return this.authService.logout(token);
  }
}
