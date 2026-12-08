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
import { AdminOnly, FamilyAccessGuard } from '../auth/family-access.guard.js';
import { extractBearerToken } from '../auth/bearer-token.js';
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
  list(@Headers('authorization') authorization?: string) {
    return this.accounts.list(extractBearerToken(authorization));
  }
  @Post()
  invite(
    @Headers('authorization') authorization: string | undefined,
    @Body() body: InviteAccountDto,
  ) {
    return this.accounts.invite(extractBearerToken(authorization), body);
  }
  @Patch(':id')
  change(
    @Headers('authorization') authorization: string | undefined,
    @Param('id') id: string,
    @Body() body: ChangeAccountDto,
  ) {
    return this.accounts.change(extractBearerToken(authorization), id, body);
  }
}
