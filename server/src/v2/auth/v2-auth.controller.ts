import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { routeThrottle } from '../../security/throttle.config.js';
import type {
  V2AuthContext,
  V2ChangePasswordDto,
  V2ForgotPasswordDto,
  V2LoginDto,
  V2RefreshDto,
  V2ResendOtpDto,
  V2ResetPasswordDto,
  V2SignupDto,
  V2UpdateProfileDto,
  V2VerifyOtpDto,
} from './v2-auth.dto.js';
import { CurrentV2Auth, V2AuthGuard } from './v2-auth.guard.js';
import { V2AuthService } from './v2-auth.service.js';

interface HttpRequestIp {
  ip?: string;
  socket?: { remoteAddress?: string };
}

@Controller('api/v2/auth')
export class V2AuthController {
  constructor(private readonly authService: V2AuthService) {}

  @Post('signup')
  @Throttle(routeThrottle(10))
  signup(@Body() body: V2SignupDto) {
    return this.authService.signup(body);
  }

  @Post('verify-otp')
  @Throttle(routeThrottle(10))
  verifyOtp(@Body() body: V2VerifyOtpDto) {
    return this.authService.verifyOtp(body);
  }

  @Post('resend-otp')
  @Throttle(routeThrottle(5))
  resendOtp(@Body() body: V2ResendOtpDto) {
    return this.authService.resendOtp(body);
  }

  @Post('login')
  @Throttle(routeThrottle(20))
  login(@Body() body: V2LoginDto, @Req() req: HttpRequestIp) {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    return this.authService.login(body, ip);
  }

  @Post('forgot-password')
  @Throttle(routeThrottle(5))
  forgotPassword(@Body() body: V2ForgotPasswordDto) {
    return this.authService.forgotPassword(body);
  }

  @Post('reset-password')
  @Throttle(routeThrottle(10))
  resetPassword(@Body() body: V2ResetPasswordDto) {
    return this.authService.resetPassword(body);
  }

  @Post('refresh')
  @Throttle(routeThrottle(15))
  refresh(@Body() body: V2RefreshDto) {
    return this.authService.refresh(body.refresh_token ?? '');
  }

  @Get('me')
  @UseGuards(V2AuthGuard)
  me(@CurrentV2Auth() auth: V2AuthContext) {
    return this.authService.me(auth);
  }

  @Patch('profile')
  @UseGuards(V2AuthGuard)
  updateProfile(
    @CurrentV2Auth() auth: V2AuthContext,
    @Body() body: V2UpdateProfileDto,
  ) {
    return this.authService.updateProfile(auth, body);
  }

  @Post('change-password')
  @UseGuards(V2AuthGuard)
  changePassword(
    @CurrentV2Auth() auth: V2AuthContext,
    @Body() body: V2ChangePasswordDto,
  ) {
    return this.authService.changePassword(auth, body);
  }

  @Post('logout')
  @UseGuards(V2AuthGuard)
  logout(@CurrentV2Auth() auth: V2AuthContext) {
    return this.authService.logout(auth);
  }
}
