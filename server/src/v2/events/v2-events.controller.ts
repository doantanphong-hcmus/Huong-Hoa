import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import type { V2AuthContext } from '../auth/v2-auth.dto.js';
import { CurrentV2Auth, V2AuthGuard } from '../auth/v2-auth.guard.js';
import {
  type CreateV2EventDto,
  type UpdateV2EventDto,
  V2EventsService,
} from './v2-events.service.js';

@Controller('api/v2/families/:familyId')
@UseGuards(V2AuthGuard)
export class V2EventsController {
  constructor(private readonly eventsService: V2EventsService) {}

  @Get('events')
  listEvents(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Query('year') year?: string,
  ) {
    const parsedYear = year ? Number(year) : undefined;
    return this.eventsService.listEvents(auth, familyId, parsedYear);
  }

  @Get('events.ics')
  @Header('Content-Type', 'text/calendar; charset=utf-8')
  async exportIcs(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Query('year') year: string | undefined,
    @Res() res: Response,
  ) {
    const parsedYear = year ? Number(year) : undefined;
    const { filename, content } = await this.eventsService.exportEventsIcs(
      auth,
      familyId,
      parsedYear,
    );
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(content);
  }

  @Get('task-templates')
  listTaskTemplates(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
  ) {
    return this.eventsService.listTaskTemplates(auth, familyId);
  }

  @Post('events')
  createEvent(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Body() body: CreateV2EventDto,
  ) {
    return this.eventsService.createEvent(auth, familyId, body);
  }

  @Get('events/:eventId')
  getEventDetail(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Param('eventId') eventId: string,
  ) {
    return this.eventsService.getEventDetail(auth, familyId, eventId);
  }

  @Patch('events/:eventId')
  updateEvent(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Param('eventId') eventId: string,
    @Body() body: UpdateV2EventDto,
  ) {
    return this.eventsService.updateEvent(auth, familyId, eventId, body);
  }

  @Delete('events/:eventId')
  deleteEvent(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Param('eventId') eventId: string,
  ) {
    return this.eventsService.deleteEvent(auth, familyId, eventId);
  }

  // ---- Menus ----

  @Post('events/:eventId/menus')
  addMenu(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Param('eventId') eventId: string,
    @Body()
    body: {
      tray_type?: 'offering' | 'banquet';
      dish_name?: string;
      source_food_id?: string | null;
      quantity_note?: string;
      estimated_cost_vnd?: number;
    },
  ) {
    return this.eventsService.addMenu(auth, familyId, eventId, body);
  }

  @Post('events/:eventId/menus/from-favorites')
  addMenusFromFavorites(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Param('eventId') eventId: string,
  ) {
    return this.eventsService.addMenusFromFavorites(auth, familyId, eventId);
  }

  @Patch('events/:eventId/menus/:menuId')
  updateMenu(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Param('eventId') eventId: string,
    @Param('menuId') menuId: string,
    @Body()
    body: {
      tray_type?: 'offering' | 'banquet';
      dish_name?: string;
      quantity_note?: string;
      estimated_cost_vnd?: number;
    },
  ) {
    return this.eventsService.updateMenu(auth, familyId, eventId, menuId, body);
  }

  @Delete('events/:eventId/menus/:menuId')
  deleteMenu(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Param('eventId') eventId: string,
    @Param('menuId') menuId: string,
  ) {
    return this.eventsService.deleteMenu(auth, familyId, eventId, menuId);
  }

  // ---- Tasks ----

  @Post('events/:eventId/tasks/apply-template')
  applyTaskTemplate(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Param('eventId') eventId: string,
    @Body() body: { template_id?: string },
  ) {
    return this.eventsService.applyTaskTemplate(
      auth,
      familyId,
      eventId,
      body.template_id ?? '',
    );
  }

  @Post('events/:eventId/tasks')
  createTask(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Param('eventId') eventId: string,
    @Body()
    body: {
      title?: string;
      description?: string;
      category?: string;
      due_date?: string | null;
      assigned_to?: string | null;
      assignee_ids?: string[];
    },
  ) {
    return this.eventsService.createTask(auth, familyId, eventId, body);
  }

  @Patch('events/:eventId/tasks/:taskId')
  updateTask(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Param('eventId') eventId: string,
    @Param('taskId') taskId: string,
    @Body()
    body: {
      title?: string;
      description?: string;
      category?: string;
      status?: 'todo' | 'in_progress' | 'done';
      due_date?: string | null;
      assigned_to?: string | null;
      assignee_ids?: string[];
      claim?: boolean;
      unclaim?: boolean;
    },
  ) {
    return this.eventsService.updateTask(auth, familyId, eventId, taskId, body);
  }

  @Delete('events/:eventId/tasks/:taskId')
  deleteTask(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Param('eventId') eventId: string,
    @Param('taskId') taskId: string,
  ) {
    return this.eventsService.deleteTask(auth, familyId, eventId, taskId);
  }

  // ---- RSVPs & Invite Links ----

  @Post('events/:eventId/rsvps')
  createRsvp(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Param('eventId') eventId: string,
    @Body()
    body: {
      household_name?: string;
      contact_phone?: string | null;
      rsvp_status?: 'pending' | 'confirmed' | 'maybe' | 'declined';
      guest_count?: number | null;
      remote_tribute_message?: string | null;
      is_self?: boolean;
    },
  ) {
    return this.eventsService.createRsvp(auth, familyId, eventId, body);
  }

  @Patch('events/:eventId/rsvps/:rsvpId')
  updateRsvp(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Param('eventId') eventId: string,
    @Param('rsvpId') rsvpId: string,
    @Body()
    body: {
      household_name?: string;
      contact_phone?: string | null;
      rsvp_status?: 'pending' | 'confirmed' | 'maybe' | 'declined';
      guest_count?: number | null;
      remote_tribute_message?: string | null;
    },
  ) {
    return this.eventsService.updateRsvp(auth, familyId, eventId, rsvpId, body);
  }

  @Delete('events/:eventId/rsvps/:rsvpId')
  deleteRsvp(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Param('eventId') eventId: string,
    @Param('rsvpId') rsvpId: string,
  ) {
    return this.eventsService.deleteRsvp(auth, familyId, eventId, rsvpId);
  }

  @Post('events/:eventId/invite-links')
  createInviteLink(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Param('eventId') eventId: string,
    @Body()
    body: {
      label?: string;
      allow_rsvp?: boolean;
      allow_tribute?: boolean;
    },
  ) {
    return this.eventsService.createInviteLink(auth, familyId, eventId, body);
  }

  @Delete('events/:eventId/invite-links/:linkId')
  revokeInviteLink(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Param('eventId') eventId: string,
    @Param('linkId') linkId: string,
  ) {
    return this.eventsService.revokeInviteLink(auth, familyId, eventId, linkId);
  }
}

@Controller('api/v2/rsvp')
export class V2PublicRsvpController {
  constructor(private readonly eventsService: V2EventsService) {}

  @Get(':token')
  getPublicRsvp(@Param('token') token: string) {
    return this.eventsService.getPublicRsvp(token);
  }

  @Post(':token')
  submitPublicRsvp(
    @Param('token') token: string,
    @Body()
    body: {
      household_name?: string;
      contact_phone?: string | null;
      rsvp_status?: 'confirmed' | 'maybe' | 'declined';
      guest_count?: number | null;
      remote_tribute_message?: string | null;
    },
  ) {
    return this.eventsService.submitPublicRsvp(token, body);
  }
}
