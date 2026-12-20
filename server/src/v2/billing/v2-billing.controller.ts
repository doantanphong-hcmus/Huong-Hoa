import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { routeThrottle } from '../../security/throttle.config.js';
import type { V2AuthContext } from '../auth/v2-auth.dto.js';
import { CurrentV2Auth, V2AuthGuard } from '../auth/v2-auth.guard.js';
import {
  type CheckoutNewFamilyDto,
  type PreviewOrCreateOrderDto,
  V2BillingService,
} from './v2-billing.service.js';

@Controller('api/v2/billing')
export class V2BillingController {
  constructor(private readonly billingService: V2BillingService) {}

  @Get('catalog')
  getCatalog() {
    return this.billingService.getCatalog();
  }

  @Post('checkout-new-family')
  @UseGuards(V2AuthGuard)
  @Throttle(routeThrottle(10))
  checkoutNewFamily(
    @CurrentV2Auth() auth: V2AuthContext,
    @Body() body: CheckoutNewFamilyDto,
  ) {
    return this.billingService.checkoutNewFamily(auth, body);
  }

  @Get('families/:familyId')
  @UseGuards(V2AuthGuard)
  getFamilyBilling(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
  ) {
    return this.billingService.getFamilyBilling(familyId, auth.user.id);
  }

  @Post('families/:familyId/preview-upgrade')
  @UseGuards(V2AuthGuard)
  previewUpgrade(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Body() body: PreviewOrCreateOrderDto,
  ) {
    return this.billingService.previewUpgrade(familyId, auth.user.id, body);
  }

  @Post('families/:familyId/orders')
  @UseGuards(V2AuthGuard)
  @Throttle(routeThrottle(10))
  createOrder(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Body() body: PreviewOrCreateOrderDto,
  ) {
    return this.billingService.createOrder(familyId, auth, body);
  }

  @Get('orders/by-token/:publicToken')
  getOrderByToken(@Param('publicToken') publicToken: string) {
    return this.billingService.getOrderByToken(publicToken);
  }

  @Post('orders/by-token/:publicToken/sandbox-confirm')
  sandboxConfirm(@Param('publicToken') publicToken: string) {
    return this.billingService.confirmSandboxOrder(publicToken);
  }

  @Post('webhooks/payos')
  @SkipThrottle()
  payosWebhook(
    @Body()
    body: {
      data?: { orderCode?: number; amount?: number; reference?: string; code?: string };
      signature?: string;
      code?: string;
    },
  ) {
    return this.billingService.handlePayosWebhook(body);
  }
}
