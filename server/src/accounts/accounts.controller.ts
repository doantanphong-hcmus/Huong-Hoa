import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AdminOnly, FamilyAccessGuard } from '../auth/family-access.guard.js';
import { extractBearerToken, familyIdFrom } from '../auth/bearer-token.js';
import { routeThrottle } from '../security/throttle.config.js';
import {
  AccountsService,
  type InviteAccountDto,
  type ChangeAccountDto,
} from './accounts.service.js';
@Controller('api/accounts')
@UseGuards(FamilyAccessGuard)
@AdminOnly()
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}
  @Get()
  list(
    @Headers('authorization') authorization?: string,
    @Headers('x-family-id') familyId?: string,
  ) {
    return this.accounts.list(
      extractBearerToken(authorization),
      familyIdFrom(familyId),
    );
  }
  @Post()
  @Throttle(routeThrottle(10))
  invite(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-family-id') familyId: string | undefined,
    @Body() body: InviteAccountDto,
  ) {
    return this.accounts.invite(
      extractBearerToken(authorization),
      familyIdFrom(familyId),
      body,
    );
  }
  @Patch(':id')
  change(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-family-id') familyId: string | undefined,
    @Param('id') id: string,
    @Body() body: ChangeAccountDto,
  ) {
    return this.accounts.change(
      extractBearerToken(authorization),
      familyIdFrom(familyId),
      id,
      body,
    );
  }
}
