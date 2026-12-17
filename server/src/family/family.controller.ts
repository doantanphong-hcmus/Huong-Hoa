import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Query,
  Patch,
  Post,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
  UseGuards,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { extractBearerToken, familyIdFrom } from '../auth/bearer-token.js';
import { FamilyAccessGuard } from '../auth/family-access.guard.js';
import type {
  SaveFamilyMemberDto,
  SetVisibilityDto,
} from './dto/save-family-member.dto.js';
import { FamilyService, type UploadedPortraitFile } from './family.service.js';

@Controller('api/family')
@UseGuards(FamilyAccessGuard)
export class FamilyController {
  constructor(private readonly familyService: FamilyService) {}

  @Get()
  loadFamily(
    @Headers('authorization') authorization?: string,
    @Headers('x-family-id') familyId?: string,
  ) {
    const token = extractBearerToken(authorization);
    return this.familyService.loadFamily(token, familyIdFrom(familyId));
  }

  @Get('memorials')
  loadMemorials(
    @Headers('authorization') authorization: string | undefined,
    @Query('year') year: string,
    @Query('years') years?: string,
    @Headers('x-family-id') familyId?: string,
  ) {
    if (years !== undefined) {
      if (typeof years !== 'string' || year !== undefined)
        throw new BadRequestException('Chỉ truyền year hoặc danh sách years.');
      return this.familyService.loadMemorialCalendars(
        extractBearerToken(authorization),
        years.split(',').map(Number),
        familyIdFrom(familyId),
      );
    }
    return this.familyService.loadMemorials(
      extractBearerToken(authorization),
      Number(year),
      familyIdFrom(familyId),
    );
  }

  @Get('memorials.ics')
  async downloadMemorialsIcs(
    @Headers('authorization') authorization: string | undefined,
    @Query('year') year: string,
    @Query('occasion_key') occasionKey?: string,
    @Headers('x-family-id') familyId?: string,
  ): Promise<StreamableFile> {
    const parsedYear = Number(year);
    const { filename, content } = await this.familyService.exportMemorialsIcs(
      extractBearerToken(authorization),
      parsedYear,
      occasionKey,
      familyIdFrom(familyId),
    );
    return new StreamableFile(Buffer.from(content, 'utf8'), {
      type: 'text/calendar; charset=utf-8',
      disposition: `attachment; filename="${filename}"`,
    });
  }

  @Post('members')
  saveMember(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-family-id') familyId: string | undefined,
    @Body() body: SaveFamilyMemberDto,
  ) {
    const token = extractBearerToken(authorization);
    return this.familyService.saveMember(token, body, familyIdFrom(familyId));
  }

  @Patch('members/:id/visibility')
  setVisibility(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-family-id') familyId: string | undefined,
    @Param('id') id: string,
    @Body() body: SetVisibilityDto,
  ) {
    const token = extractBearerToken(authorization);
    return this.familyService.setDeceasedHidden(
      token,
      id,
      body.hidden,
      familyIdFrom(familyId),
    );
  }

  @Post('portraits')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  uploadPortrait(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-family-id') familyId: string | undefined,
    @UploadedFile() file?: UploadedPortraitFile,
  ) {
    const token = extractBearerToken(authorization);
    return this.familyService.uploadPortrait(
      token,
      file,
      familyIdFrom(familyId),
    );
  }
}
