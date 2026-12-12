import { Body, Controller, Get, Post } from '@nestjs/common';
import { PlansService, type CheckoutDto } from './plans.service.js';

@Controller('api/plans')
export class PlansController {
  constructor(private readonly plans: PlansService) {}

  @Get()
  list() {
    return this.plans.list();
  }

  @Post('checkout')
  checkout(@Body() body: CheckoutDto) {
    return this.plans.checkout(body);
  }
}
