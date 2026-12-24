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
import { V2FinancesService, type FinanceBody } from './v2-finances.service.js';

@Controller('api/v2/families/:familyId/events/:eventId/finances')
@UseGuards(V2AuthGuard)
export class V2FinancesController {
  constructor(private readonly finances: V2FinancesService) {}

  @Get()
  list(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') family: string,
    @Param('eventId') event: string,
    @Query()
    query: { type?: string; q?: string; page?: string; status?: string },
  ) {
    return this.finances.list(auth, family, event, query);
  }
  @Post()
  create(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') family: string,
    @Param('eventId') event: string,
    @Body() body: FinanceBody,
  ) {
    return this.finances.save(auth, family, event, body ?? {});
  }
  @Get(':id')
  detail(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') family: string,
    @Param('eventId') event: string,
    @Param('id') id: string,
  ) {
    return this.finances.detail(auth, family, event, id);
  }
  @Patch(':id')
  update(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') family: string,
    @Param('eventId') event: string,
    @Param('id') id: string,
    @Body() body: FinanceBody,
  ) {
    return this.finances.save(auth, family, event, body ?? {}, id);
  }
  @Post(':id/void')
  void(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') family: string,
    @Param('eventId') event: string,
    @Param('id') id: string,
    @Body() body: FinanceBody,
  ) {
    return this.finances.void(auth, family, event, id, body ?? {});
  }
  @Get(':id/receipts/:receiptId')
  receipt(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') family: string,
    @Param('eventId') event: string,
    @Param('id') id: string,
    @Param('receiptId') receipt: string,
  ) {
    return this.finances.getReceipt(auth, family, event, id, receipt);
  }
}
