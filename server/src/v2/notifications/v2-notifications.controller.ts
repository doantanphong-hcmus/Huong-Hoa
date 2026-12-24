import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { V2AuthContext } from '../auth/v2-auth.dto.js';
import { CurrentV2Auth, V2AuthGuard } from '../auth/v2-auth.guard.js';
import { V2NotificationsService } from './v2-notifications.service.js';

@Controller('api/v2')
@UseGuards(V2AuthGuard)
export class V2NotificationsController {
  constructor(private readonly notificationsService: V2NotificationsService) {}

  @Get('notifications')
  list(
    @CurrentV2Auth() auth: V2AuthContext,
    @Query('family_id') familyId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.notificationsService.listNotifications(
      auth.user.id,
      familyId,
      limit ? Number(limit) : 20,
    );
  }

  @Patch('notifications/:id/read')
  markRead(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('id') id: string,
  ) {
    return this.notificationsService.markAsRead(auth.user.id, id);
  }

  @Post('notifications/read-all')
  markAllRead(
    @CurrentV2Auth() auth: V2AuthContext,
    @Body() body: { family_id?: string },
  ) {
    return this.notificationsService.markAllAsRead(
      auth.user.id,
      body?.family_id,
    );
  }

  @Patch('notifications/preferences')
  updatePreferences(
    @CurrentV2Auth() auth: V2AuthContext,
    @Body() body: { email_reminders_enabled?: boolean },
  ) {
    return this.notificationsService.updatePreferences(
      auth.user.id,
      Boolean(body?.email_reminders_enabled),
    );
  }

  @Post('families/:familyId/reminders/trigger')
  triggerFamilyReminders(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
  ) {
    return this.notificationsService.triggerFamilySweep(familyId, auth.user.id);
  }
}
