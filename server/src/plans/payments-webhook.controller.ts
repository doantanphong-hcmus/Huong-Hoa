import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { PlansService } from './plans.service.js';

@Controller('api/payments/webhook')
export class PaymentsWebhookController {
  constructor(private readonly plans: PlansService) {}

  @Post('payos')
  @HttpCode(200)
  @SkipThrottle()
  handlePayOS(@Body() body: unknown) {
    return this.plans.handlePayOSWebhook(body);
  }
}
