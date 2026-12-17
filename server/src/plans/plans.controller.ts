import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { routeThrottle } from '../security/throttle.config.js';
import { PlansService, type CheckoutDto } from './plans.service.js';

@Controller('api/plans')
export class PlansController {
  constructor(private readonly plans: PlansService) {}

  @Get()
  list() {
    return this.plans.list();
  }

  @Post('checkout')
  @Throttle(routeThrottle(3))
  checkout(@Body() body: CheckoutDto) {
    return this.plans.checkout(body);
  }

  @Get('orders/:orderCode')
  getOrder(@Param('orderCode') orderCode: string) {
    return this.plans.getOrderStatus(orderCode);
  }
}
