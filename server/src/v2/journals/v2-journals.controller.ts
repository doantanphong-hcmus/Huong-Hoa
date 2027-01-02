import {
  Body,
  Controller,
  Get,
  Param,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { V2AuthContext } from '../auth/v2-auth.dto.js';
import { CurrentV2Auth, V2AuthGuard } from '../auth/v2-auth.guard.js';
import { V2JournalsService, type JournalBody } from './v2-journals.service.js';

@Controller('api/v2/families/:familyId')
@UseGuards(V2AuthGuard)
export class V2JournalsController {
  constructor(private readonly journals: V2JournalsService) {}

  @Get('events/:eventId/journal')
  get(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') family: string,
    @Param('eventId') event: string,
  ) {
    return this.journals.get(auth, family, event);
  }

  @Put('events/:eventId/journal')
  save(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') family: string,
    @Param('eventId') event: string,
    @Body() body: JournalBody,
  ) {
    return this.journals.save(auth, family, event, body ?? {});
  }

  @Get('journal-suggestion')
  suggestion(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') family: string,
    @Query() query: { member_ids?: string; source_event_id?: string },
  ) {
    return this.journals.suggestion(auth, family, query);
  }
}
