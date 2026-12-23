import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { familyIdFrom } from '../../auth/bearer-token.js';
import type {
  SaveFamilyMemberDto,
  SetVisibilityDto,
} from '../../family/dto/save-family-member.dto.js';
import type { UploadedPortraitFile } from '../../family/family.service.js';
import type { V2AuthContext } from '../auth/v2-auth.dto.js';
import { CurrentV2Auth, V2AuthGuard } from '../auth/v2-auth.guard.js';
import { V2WorkspaceService } from './v2-workspace.service.js';

@Controller('api/v2/workspace')
@UseGuards(V2AuthGuard)
export class V2WorkspaceController {
  constructor(private readonly ws: V2WorkspaceService) {}

  @Get('auth/session')
  getSession(
    @CurrentV2Auth() auth: V2AuthContext,
    @Headers('x-family-id') familyId?: string,
  ) {
    return this.ws.getSessionUser(auth, familyIdFrom(familyId));
  }

  @Get('family')
  getFamily(
    @CurrentV2Auth() auth: V2AuthContext,
    @Headers('x-family-id') familyId?: string,
  ) {
    return this.ws.getFamily(auth, familyIdFrom(familyId));
  }

  @Get('family/memorials')
  getMemorials(
    @CurrentV2Auth() auth: V2AuthContext,
    @Query('year') year?: string,
    @Query('years') years?: string,
    @Headers('x-family-id') familyId?: string,
  ) {
    if (years !== undefined) {
      return this.ws.getMemorialCalendars(
        auth,
        years.split(',').map(Number),
        familyIdFrom(familyId),
      );
    }
    return this.ws.getMemorialsYear(auth, Number(year), familyIdFrom(familyId));
  }

  @Get('family/memorials.ics')
  async downloadIcs(
    @CurrentV2Auth() auth: V2AuthContext,
    @Query('year') year: string,
    @Query('occasion_key') occasionKey?: string,
    @Headers('x-family-id') familyId?: string,
  ): Promise<StreamableFile> {
    const { filename, content } = await this.ws.exportIcs(
      auth,
      Number(year),
      occasionKey,
      familyIdFrom(familyId),
    );
    return new StreamableFile(Buffer.from(content, 'utf8'), {
      type: 'text/calendar; charset=utf-8',
      disposition: `attachment; filename="${filename}"`,
    });
  }

  @Post('family/members')
  saveMember(
    @CurrentV2Auth() auth: V2AuthContext,
    @Body() body: SaveFamilyMemberDto,
    @Headers('x-family-id') familyId?: string,
  ) {
    return this.ws.saveMember(auth, body, familyIdFrom(familyId));
  }

  @Patch('family/members/:id/visibility')
  setVisibility(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('id') id: string,
    @Body() body: SetVisibilityDto,
    @Headers('x-family-id') familyId?: string,
  ) {
    return this.ws.setVisibility(auth, id, body.hidden, familyIdFrom(familyId));
  }

  @Post('family/portraits')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  uploadPortrait(@UploadedFile() file?: UploadedPortraitFile) {
    if (!file?.buffer) {
      throw new BadRequestException('Vui lòng chọn ảnh chân dung.');
    }
    const base64 = file.buffer.toString('base64');
    return { url: `data:${file.mimetype || 'image/png'};base64,${base64}` };
  }

  @Get('preparations')
  listPreparations(
    @CurrentV2Auth() auth: V2AuthContext,
    @Query('occasion_key') occasionKey?: string,
    @Headers('x-family-id') familyId?: string,
  ) {
    return this.ws.listPreparations(auth, occasionKey, familyIdFrom(familyId));
  }

  @Get('preparations/assignees')
  listAssignees(
    @CurrentV2Auth() auth: V2AuthContext,
    @Headers('x-family-id') familyId?: string,
  ) {
    return this.ws.listAssignees(auth, familyIdFrom(familyId));
  }

  @Post('preparations/tasks')
  createTask(
    @CurrentV2Auth() auth: V2AuthContext,
    @Body()
    body: {
      occasion_key: string;
      title: string;
      due?: string;
      done?: boolean;
      assigned_to?: string | null;
    },
    @Headers('x-family-id') familyId?: string,
  ) {
    return this.ws.createTask(auth, body, familyIdFrom(familyId));
  }

  @Patch('preparations/tasks/:id')
  updateTask(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('id') id: string,
    @Body()
    body: {
      title?: string;
      due?: string;
      done?: boolean;
      assigned_to?: string | null;
    },
    @Headers('x-family-id') familyId?: string,
  ) {
    return this.ws.updateTask(auth, id, body, familyIdFrom(familyId));
  }

  @Patch('preparations/tasks/:id/status')
  updateTaskStatus(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('id') id: string,
    @Body() body: { done: boolean },
    @Headers('x-family-id') familyId?: string,
  ) {
    return this.ws.updateTaskStatus(auth, id, Boolean(body.done), familyIdFrom(familyId));
  }

  @Delete('preparations/tasks/:id')
  deleteTask(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('id') id: string,
    @Headers('x-family-id') familyId?: string,
  ) {
    return this.ws.deleteTask(auth, id, familyIdFrom(familyId));
  }

  @Post('preparations/households')
  createHousehold(
    @CurrentV2Auth() auth: V2AuthContext,
    @Body() body: { occasion_key: string; name: string; response?: string; people?: number | null },
    @Headers('x-family-id') familyId?: string,
  ) {
    return this.ws.createHousehold(auth, body, familyIdFrom(familyId));
  }

  @Patch('preparations/households/:id')
  updateHousehold(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('id') id: string,
    @Body() body: { name?: string; response?: string; people?: number | null },
    @Headers('x-family-id') familyId?: string,
  ) {
    return this.ws.updateHousehold(auth, id, body, familyIdFrom(familyId));
  }

  @Delete('preparations/households/:id')
  deleteHousehold(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('id') id: string,
    @Headers('x-family-id') familyId?: string,
  ) {
    return this.ws.deleteHousehold(auth, id, familyIdFrom(familyId));
  }

  @Get('memories')
  listMemories(
    @CurrentV2Auth() auth: V2AuthContext,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Headers('x-family-id') familyId?: string,
  ) {
    return this.ws.listMemories(
      auth,
      Number(page || 1),
      Number(limit || 20),
      familyIdFrom(familyId),
    );
  }

  @Post('memories/media')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 25 * 1024 * 1024 } }))
  uploadMemoryMedia(@UploadedFile() file?: UploadedPortraitFile) {
    if (!file?.buffer) {
      throw new BadRequestException('Vui lòng chọn tệp ảnh hoặc video.');
    }
    const mime = file.mimetype || 'image/png';
    const kind = mime.startsWith('video/') ? 'video' : 'image';
    const url = `data:${mime};base64,${file.buffer.toString('base64')}`;
    return {
      id: `local-${Date.now()}`,
      kind,
      name: 'media',
      path: url,
      url,
      mime_type: mime,
      size: file.size ?? file.buffer.length,
    };
  }

  @Get('memories/media/signed-url')
  getMemoryMediaSignedUrl(@Query('path') path?: string) {
    return { path: path ?? '', url: path ?? '' };
  }

  @Post('memories')
  createMemory(
    @CurrentV2Auth() auth: V2AuthContext,
    @Body()
    body: {
      title: string;
      content: string;
      occasion_key?: string;
      occasion_title?: string;
      media?: Array<{
        kind?: string;
        name?: string;
        url?: string;
        mime_type?: string;
        size?: number;
      }>;
    },
    @Headers('x-family-id') familyId?: string,
  ) {
    return this.ws.createMemory(auth, body, familyIdFrom(familyId));
  }

  @Patch('memories/:id')
  updateMemory(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('id') id: string,
    @Body() body: { title?: string; content?: string },
    @Headers('x-family-id') familyId?: string,
  ) {
    return this.ws.updateMemory(auth, id, body, familyIdFrom(familyId));
  }

  @Delete('memories/:id')
  deleteMemory(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('id') id: string,
    @Headers('x-family-id') familyId?: string,
  ) {
    return this.ws.deleteMemory(auth, id, familyIdFrom(familyId));
  }

  @Post('memories/:id/like')
  toggleLike(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('id') id: string,
    @Headers('x-family-id') familyId?: string,
  ) {
    return this.ws.toggleMemoryLike(auth, id, familyIdFrom(familyId));
  }

  @Get('accounts')
  listAccounts(
    @CurrentV2Auth() auth: V2AuthContext,
    @Headers('x-family-id') familyId?: string,
  ) {
    return this.ws.listAccounts(auth, familyIdFrom(familyId));
  }

  @Post('accounts')
  inviteAccount(
    @CurrentV2Auth() auth: V2AuthContext,
    @Body() body: { email: string; full_name: string; role: 'Admin' | 'Member' },
    @Headers('x-family-id') familyId?: string,
  ) {
    return this.ws.inviteAccount(auth, body, familyIdFrom(familyId));
  }

  @Patch('accounts/:id')
  updateAccount(
    @CurrentV2Auth() auth: V2AuthContext,
    @Param('id') id: string,
    @Body() body: { role?: 'Admin' | 'Member'; is_locked?: boolean },
    @Headers('x-family-id') familyId?: string,
  ) {
    return this.ws.updateAccount(auth, id, body, familyIdFrom(familyId));
  }
}
