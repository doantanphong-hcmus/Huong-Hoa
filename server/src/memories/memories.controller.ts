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
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { extractBearerToken, familyIdFrom } from '../auth/bearer-token.js';
import {
  FamilyAccessGuard,
  MemberAllowed,
} from '../auth/family-access.guard.js';
import type {
  CreateMemoryDto,
  UpdateMemoryDto,
  UploadedMemoryFile,
} from './dto/memories.dto.js';
import { MemoriesService } from './memories.service.js';

@Controller('api/memories')
@UseGuards(FamilyAccessGuard)
export class MemoriesController {
  constructor(private readonly memoriesService: MemoriesService) {}

  @Get()
  list(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-family-id') familyId: string | undefined,
    @Query('occasion_key') occasionKey?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.memoriesService.list(
      extractBearerToken(authorization),
      { occasionKey, page, limit },
      familyIdFrom(familyId),
    );
  }

  @Post('media')
  @MemberAllowed()
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 25 * 1024 * 1024 } }),
  )
  uploadMedia(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-family-id') familyId: string | undefined,
    @UploadedFile() file?: UploadedMemoryFile,
  ) {
    return this.memoriesService.uploadMedia(
      extractBearerToken(authorization),
      file,
      familyIdFrom(familyId),
    );
  }

  @Get('media/signed-url')
  getSignedMediaUrl(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-family-id') familyId: string | undefined,
    @Query('path') path = '',
  ) {
    return this.memoriesService.getSignedMediaUrl(
      extractBearerToken(authorization),
      path,
      familyIdFrom(familyId),
    );
  }

  @Post()
  @MemberAllowed()
  create(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-family-id') familyId: string | undefined,
    @Body() body: CreateMemoryDto,
  ) {
    return this.memoriesService.create(
      extractBearerToken(authorization),
      body,
      familyIdFrom(familyId),
    );
  }

  @Patch(':id')
  @MemberAllowed()
  update(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-family-id') familyId: string | undefined,
    @Param('id') id: string,
    @Body() body: UpdateMemoryDto,
  ) {
    return this.memoriesService.update(
      extractBearerToken(authorization),
      id,
      body,
      familyIdFrom(familyId),
    );
  }

  @Delete(':id')
  @MemberAllowed()
  remove(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-family-id') familyId: string | undefined,
    @Param('id') id: string,
  ) {
    return this.memoriesService.remove(
      extractBearerToken(authorization),
      id,
      familyIdFrom(familyId),
    );
  }

  @Post(':id/like')
  @MemberAllowed()
  toggleLike(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-family-id') familyId: string | undefined,
    @Param('id') id: string,
  ) {
    return this.memoriesService.toggleLike(
      extractBearerToken(authorization),
      id,
      familyIdFrom(familyId),
    );
  }
}
