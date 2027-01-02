import { Module } from '@nestjs/common';
import { V2FinancesController } from './finances/v2-finances.controller.js';
import { V2FinancesService } from './finances/v2-finances.service.js';
import { V2AuthController } from './auth/v2-auth.controller.js';
import { V2AuthGuard } from './auth/v2-auth.guard.js';
import { V2AuthService } from './auth/v2-auth.service.js';
import { V2BillingController } from './billing/v2-billing.controller.js';
import { V2BillingService } from './billing/v2-billing.service.js';
import {
  V2EventsController,
  V2PublicRsvpController,
} from './events/v2-events.controller.js';
import { V2EventsService } from './events/v2-events.service.js';
import { V2FamiliesController } from './families/v2-families.controller.js';
import { V2FamiliesService } from './families/v2-families.service.js';
import { V2MailService } from './mail/v2-mail.service.js';
import { V2NotificationsController } from './notifications/v2-notifications.controller.js';
import { V2NotificationsService } from './notifications/v2-notifications.service.js';
import { V2WorkspaceController } from './workspace/v2-workspace.controller.js';
import { V2WorkspaceService } from './workspace/v2-workspace.service.js';

import { V2PrayersController } from './prayers/v2-prayers.controller.js';
import { V2PrayersService } from './prayers/v2-prayers.service.js';
import { V2JournalsController } from './journals/v2-journals.controller.js';
import { V2JournalsService } from './journals/v2-journals.service.js';

@Module({
  controllers: [
    V2FinancesController,
    V2AuthController,
    V2FamiliesController,
    V2BillingController,
    V2EventsController,
    V2PublicRsvpController,
    V2NotificationsController,
    V2WorkspaceController,
    V2PrayersController,
    V2JournalsController,
  ],
  providers: [
    V2FinancesService,
    V2MailService,
    V2AuthService,
    V2AuthGuard,
    V2FamiliesService,
    V2BillingService,
    V2EventsService,
    V2NotificationsService,
    V2WorkspaceService,
    V2PrayersService,
    V2JournalsService,
  ],
  exports: [
    V2MailService,
    V2AuthService,
    V2AuthGuard,
    V2FamiliesService,
    V2BillingService,
    V2EventsService,
    V2NotificationsService,
    V2WorkspaceService,
    V2PrayersService,
    V2JournalsService,
  ],
})
export class V2Module {}
