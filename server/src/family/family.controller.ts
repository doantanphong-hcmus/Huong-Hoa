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
  UploadedFile,
  UseInterceptors,
  UseGuards,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { extractBearerToken } from '../auth/bearer-token.js';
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
  loadFamily(@Headers('authorization') authorization?: string) {
    const token = extractBearerToken(authorization);
    return this.familyService.loadFamily(token);
  }

  @Get('memorials')
  loadMemorials(
    @Headers('authorization') authorization: string | undefined,
    @Query('year') year: string,
    @Query('years') years?: string,
  ) {
    if (years !== undefined) {
      if (typeof years !== 'string' || year !== undefined)
        throw new BadRequestException('Chỉ truyền year hoặc danh sách years.');
      return this.familyService.loadMemorialCalendars(
        extractBearerToken(authorization),
        years.split(',').map(Number),
      );
    }
    return this.familyService.loadMemorials(
      extractBearerToken(authorization),
      Number(year),
    );
  }

  @Post('members')
  saveMember(
    @Headers('authorization') authorization: string | undefined,
    @Body() body: SaveFamilyMemberDto,
  ) {
    const token = extractBearerToken(authorization);
    return this.familyService.saveMember(token, body);
  }

  @Patch('members/:id/visibility')
  setVisibility(
    @Headers('authorization') authorization: string | undefined,
    @Param('id') id: string,
    @Body() body: SetVisibilityDto,
  ) {
    const token = extractBearerToken(authorization);
    return this.familyService.setDeceasedHidden(token, id, body.hidden);
  }

  @Post('portraits')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  uploadPortrait(
    @Headers('authorization') authorization: string | undefined,
    @UploadedFile() file?: UploadedPortraitFile,
  ) {
    const token = extractBearerToken(authorization);
    return this.familyService.uploadPortrait(token, file);
  }
}
