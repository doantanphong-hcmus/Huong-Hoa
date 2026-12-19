import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { extractBearerToken, familyIdFrom } from '../auth/bearer-token.js';
import {
  FamilyAccessGuard,
  MemberAllowed,
} from '../auth/family-access.guard.js';
import type {
  CreateMemorialHouseholdDto,
  CreateMemorialTaskDto,
  UpdateMemorialHouseholdDto,
  UpdateMemorialTaskDto,
  UpdateMemorialTaskStatusDto,
} from './dto/preparations.dto.js';
import { PreparationsService } from './preparations.service.js';

@Controller('api/preparations')
@UseGuards(FamilyAccessGuard)
export class PreparationsController {
  constructor(private readonly preparationsService: PreparationsService) {}

  @Get()
  list(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-family-id') familyId: string | undefined,
    @Query('occasion_key') occasionKey?: string,
  ) {
    return this.preparationsService.list(
      extractBearerToken(authorization),
      occasionKey,
      familyIdFrom(familyId),
    );
  }

  @Get('assignees')
  listAssignees(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-family-id') familyId: string | undefined,
  ) {
    return this.preparationsService.listAssignees(
      extractBearerToken(authorization),
      familyIdFrom(familyId),
    );
  }

  @Post('tasks')
  createTask(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-family-id') familyId: string | undefined,
    @Body() body: CreateMemorialTaskDto,
  ) {
    return this.preparationsService.createTask(
      extractBearerToken(authorization),
      body,
      familyIdFrom(familyId),
    );
  }

  @Patch('tasks/:id/status')
  @MemberAllowed()
  updateTaskStatus(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-family-id') familyId: string | undefined,
    @Param('id') id: string,
    @Body() body: UpdateMemorialTaskStatusDto,
  ) {
    return this.preparationsService.updateTaskStatus(
      extractBearerToken(authorization),
      id,
      body,
      familyIdFrom(familyId),
    );
  }

  @Patch('tasks/:id')
  updateTask(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-family-id') familyId: string | undefined,
    @Param('id') id: string,
    @Body() body: UpdateMemorialTaskDto,
  ) {
    return this.preparationsService.updateTask(
      extractBearerToken(authorization),
      id,
      body,
      familyIdFrom(familyId),
    );
  }

  @Delete('tasks/:id')
  deleteTask(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-family-id') familyId: string | undefined,
    @Param('id') id: string,
  ) {
    return this.preparationsService.deleteTask(
      extractBearerToken(authorization),
      id,
      familyIdFrom(familyId),
    );
  }

  @Post('households')
  createHousehold(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-family-id') familyId: string | undefined,
    @Body() body: CreateMemorialHouseholdDto,
  ) {
    return this.preparationsService.createHousehold(
      extractBearerToken(authorization),
      body,
      familyIdFrom(familyId),
    );
  }

  @Patch('households/:id')
  updateHousehold(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-family-id') familyId: string | undefined,
    @Param('id') id: string,
    @Body() body: UpdateMemorialHouseholdDto,
  ) {
    return this.preparationsService.updateHousehold(
      extractBearerToken(authorization),
      id,
      body,
      familyIdFrom(familyId),
    );
  }

  @Delete('households/:id')
  deleteHousehold(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-family-id') familyId: string | undefined,
    @Param('id') id: string,
  ) {
    return this.preparationsService.deleteHousehold(
      extractBearerToken(authorization),
      id,
      familyIdFrom(familyId),
    );
  }
}
