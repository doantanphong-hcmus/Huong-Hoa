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
import {
  type AddV2MemberDto,
  type CreateV2FamilyDto,
  type CreateV2InvitationDto,
  V2FamiliesService,
  type V2Role,
} from './v2-families.service.js';

@Controller('api/v2/families')
@UseGuards(V2AuthGuard)
export class V2FamiliesController {
  constructor(private readonly familiesService: V2FamiliesService) {}

  @Get()
  list(@CurrentV2Auth() auth: V2AuthContext) {
    return this.familiesService.listMyFamilies(auth.user.id);
  }

  @Post()
  create(@CurrentV2Auth() auth: V2AuthContext, @Body() body: CreateV2FamilyDto) {
    return this.familiesService.createFamily(auth, body);
  }

  @Post('join')
  join(@CurrentV2Auth() auth: V2AuthContext, @Body() body: { code?: string }) {
    return this.familiesService.joinByCode(auth.user.id, body.code ?? '');
  }

  @Get(':familyId/overview')
  overview(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Query('year') year?: string,
  ) {
    const parsedYear = year ? Number(year) : undefined;
    return this.familiesService.getOverview(familyId, auth.user.id, parsedYear);
  }

  @Post(':familyId/members')
  addMember(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Body() body: AddV2MemberDto,
  ) {
    return this.familiesService.addMember(familyId, auth.user.id, body);
  }

  @Get(':familyId/memberships')
  memberships(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
  ) {
    return this.familiesService.listMemberships(familyId, auth.user.id);
  }

  @Post(':familyId/invitations')
  createInvitation(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Body() body: CreateV2InvitationDto,
  ) {
    return this.familiesService.createInvitation(familyId, auth.user.id, body);
  }

  @Patch(':familyId/memberships/:userId')
  updateMembership(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Param('userId') targetUserId: string,
    @Body() body: { role?: V2Role; status?: 'active' | 'locked' | 'removed' },
  ) {
    return this.familiesService.updateMembership(
      familyId,
      auth.user.id,
      targetUserId,
      body,
    );
  }

  @Post(':familyId/memberships/:userId/reset-temp-password')
  resetMemberTempPassword(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Param('userId') targetUserId: string,
  ) {
    return this.familiesService.resetMemberTempPassword(
      familyId,
      auth.user.id,
      targetUserId,
    );
  }

  @Post(':familyId/transfer-ownership')
  transferOwnership(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('familyId') familyId: string,
    @Body() body: { new_owner_id?: string; password?: string },
  ) {
    return this.familiesService.transferOwnership(
      familyId,
      auth.user.id,
      body.new_owner_id ?? '',
      body.password ?? '',
    );
  }
}
