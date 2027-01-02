import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { V2AuthContext } from '../auth/v2-auth.dto.js';
import { CurrentV2Auth, V2AuthGuard } from '../auth/v2-auth.guard.js';
import { V2PrayersService, type PrayerBody } from './v2-prayers.service.js';

@Controller('api/v2/families/:familyId')
@UseGuards(V2AuthGuard)
export class V2PrayersController {
  constructor(private readonly prayers: V2PrayersService) {}

  @Get('prayer-templates')
  list(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') family: string,
    @Query() query: { ritual_kind?: string; region_dialect?: string },
  ) {
    return this.prayers.list(auth, family, query);
  }

  @Post('prayer-templates')
  create(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') family: string,
    @Body() body: PrayerBody,
  ) {
    return this.prayers.create(auth, family, body ?? {});
  }

  @Patch('prayer-templates/:id')
  update(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') family: string,
    @Param('id') id: string,
    @Body() body: PrayerBody,
  ) {
    return this.prayers.update(auth, family, id, body ?? {});
  }

  @Delete('prayer-templates/:id')
  remove(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') family: string,
    @Param('id') id: string,
  ) {
    return this.prayers.remove(auth, family, id);
  }

  @Get('events/:eventId/prayers/:templateId')
  render(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') family: string,
    @Param('eventId') event: string,
    @Param('templateId') template: string,
  ) {
    return this.prayers.render(auth, family, event, template);
  }
}
