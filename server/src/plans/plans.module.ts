import { Module } from '@nestjs/common';
import { MockPaymentProvider } from './payment-provider.js';
import { PaymentsWebhookController } from './payments-webhook.controller.js';
import { PayOSPaymentProvider } from './payos.provider.js';
import { PlansController } from './plans.controller.js';
import { PlansService } from './plans.service.js';

@Module({
  controllers: [PlansController, PaymentsWebhookController],
  providers: [PlansService, MockPaymentProvider, PayOSPaymentProvider],
})
export class PlansModule {}
