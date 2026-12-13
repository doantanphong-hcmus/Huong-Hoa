import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { isUuid } from '../auth/bearer-token.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import type {
  CreateMemoryDto,
  FamilyMemoryRow,
  MemoryEntryItem,
  MemoryMediaInputDto,
  MemoryMediaItem,
  MemoryMediaKind,
  StoredMemoryMediaItem,
  UpdateMemoryDto,
  UploadedMemoryFile,
} from './dto/memories.dto.js';

const MEMORY_COLUMNS =
  'id,family_owner_id,author_id,author_name,occasion_key,occasion_title,title,content,media,created_at,updated_at';

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const ALLOWED_VIDEO_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;
const MAX_MEDIA_ITEMS = 20;
const SIGNED_URL_TTL_SECONDS = 3600;

@Injectable()
export class MemoriesService {
  private readonly logger = new Logger(MemoriesService.name);

  constructor(private readonly supabaseService: SupabaseService) {}

  private fail(error: { code?: string; message: string }): never {
    if (error.code === '42501') throw new ForbiddenException(error.message);
    throw new BadRequestException(error.message);
  }

  private normalizeRequiredText(
    value: unknown,
    maxLength: number,
    message: string,
  ): string {
    if (typeof value !== 'string') throw new BadRequestException(message);
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > maxLength) {
      throw new BadRequestException(message);
    }
    return trimmed;
  }

  private async resolveCallerContext(
    accessToken: string,
    familyId?: string,
  ): Promise<{
    client: ReturnType<SupabaseService['createUserClient']>;
    userId: string;
    authorName: string;
    familyOwnerId: string;
  }> {
    const [{ data: authData, error: authError }, accessRes] = await Promise.all([
      this.supabaseService.createAnonClient().auth.getUser(accessToken),
      this.supabaseService
        .createUserClient(accessToken, familyId)
        .rpc('get_family_access'),
    ]);
    if (authError || !authData.user) {
      throw new UnauthorizedException(
        authError?.message ?? 'Phiên đăng nhập không hợp lệ.',
      );
    }
    if (accessRes.error || !accessRes.data?.family_owner_id) {
      throw new ForbiddenException(
        accessRes.error?.message ?? 'Tài khoản chưa được cấp quyền gia đình.',
      );
    }
    const metaName =
      typeof authData.user.user_metadata?.full_name === 'string'
        ? authData.user.user_metadata.full_name.trim()
        : '';
    const authorName = (
      metaName ||
      authData.user.email ||
      'Thành viên'
    ).slice(0, 120);

    return {
      client: this.supabaseService.createUserClient(accessToken, familyId),
      userId: authData.user.id,
      authorName,
      familyOwnerId: accessRes.data.family_owner_id as string,
    };
  }

  private extractStoragePath(
    candidate: string,
    bucketBaseUrl?: string,
  ): string | null {
    const trimmed = candidate.trim();
    if (!trimmed) return null;
    if (!trimmed.includes('://')) return trimmed;
    try {
      const parsed = new URL(trimmed);
      if (bucketBaseUrl) {
        const root = new URL(bucketBaseUrl);
        if (parsed.origin !== root.origin) return null;
      }
      const match = parsed.pathname.match(
        /^\/storage\/v1\/object\/(?:public|sign)\/memories\/(.+)$/,
      );
      return match ? decodeURIComponent(match[1]) : null;
    } catch {
      return null;
    }
  }

  private assertSafeFamilyPath(
    path: string | null,
    familyOwnerId: string,
  ): string {
    if (
      !path ||
      path.includes('..') ||
      path.includes('?') ||
      path.includes('#') ||
      !path.startsWith(`${familyOwnerId}/`)
    ) {
      throw new BadRequestException('Đường dẫn tệp kỷ niệm không hợp lệ.');
    }
    return path;
  }

  private sanitizeMediaList(
    media: unknown,
    familyOwnerId: string,
    bucketBaseUrl?: string,
  ): StoredMemoryMediaItem[] {
    if (media === undefined) return [];
    if (!Array.isArray(media) || media.length > MAX_MEDIA_ITEMS) {
      throw new BadRequestException(
        `Danh sách ảnh/video tối đa ${MAX_MEDIA_ITEMS} tệp.`,
      );
    }
    return media.map((raw, index) => {
      const item = raw as MemoryMediaInputDto;
      const kind: MemoryMediaKind = item?.kind;
      if (kind !== 'image' && kind !== 'video') {
        throw new BadRequestException('Loại tệp kỷ niệm phải là image hoặc video.');
      }
      const rawLocation =
        typeof item.path === 'string' && item.path.trim()
          ? item.path
          : typeof item.url === 'string'
            ? item.url
            : '';
      const path = this.assertSafeFamilyPath(
        this.extractStoragePath(rawLocation, bucketBaseUrl),
        familyOwnerId,
      );
      const name = this.normalizeRequiredText(
        item.name ?? path.split('/').pop() ?? `media-${index + 1}`,
        200,
        'Tên tệp kỷ niệm không hợp lệ.',
      );
      const id =
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim().slice(0, 80)
          : `${Date.now()}-${index}`;

      return {
        id,
        kind,
        path,
        name,
        ...(typeof item.mime_type === 'string' ? { mime_type: item.mime_type } : {}),
        ...(typeof item.size === 'number' && Number.isFinite(item.size)
          ? { size: item.size }
          : {}),
      };
    });
  }

  private async signPaths(
    client: ReturnType<SupabaseService['createUserClient']>,
    paths: string[],
  ): Promise<Map<string, string>> {
    const urls = new Map<string, string>();
    const uniquePaths = Array.from(new Set(paths.filter(Boolean)));
    if (uniquePaths.length === 0) return urls;
    const bucket = client.storage?.from('memories');
    if (!bucket) return urls;
    try {
      const signed = await bucket.createSignedUrls(
        uniquePaths,
        SIGNED_URL_TTL_SECONDS,
      );
      if (signed.error) {
        this.logger.warn(
          'Không ký được URL tệp ký niệm; trả danh sách ký ức với URL rỗng.',
        );
        return urls;
      }
      for (const item of signed.data ?? []) {
        if (item.path && item.signedUrl && !item.error) {
          urls.set(item.path, item.signedUrl);
        }
      }
    } catch {
      this.logger.warn(
        'Dịch vụ lưu trữ ký niệm không phản hồi; trả danh sách ký ức không kèm media URL.',
      );
    }
    return urls;
  }

  private async hydrateMemories(
    client: ReturnType<SupabaseService['createUserClient']>,
    rows: FamilyMemoryRow[],
    currentUserId: string,
  ): Promise<MemoryEntryItem[]> {
    if (rows.length === 0) return [];
    const memoryIds = rows.map((row) => row.id);
    const allPaths = rows.flatMap((row) =>
      (Array.isArray(row.media) ? row.media : []).map((m) => m.path),
    );

    const [signedUrls, likesRes] = await Promise.all([
      this.signPaths(client, allPaths),
      client
        .from('family_memory_likes')
        .select('memory_id,user_id')
        .in('memory_id', memoryIds),
    ]);

    const likeCounts = new Map<string, number>();
    const likedByMe = new Set<string>();
    if (likesRes.error) {
      this.logger.warn('Không tải được lượt trân trọng ký ức.');
    } else {
      for (const like of (likesRes.data ?? []) as Array<{
        memory_id: string;
        user_id: string;
      }>) {
        likeCounts.set(like.memory_id, (likeCounts.get(like.memory_id) ?? 0) + 1);
        if (like.user_id === currentUserId) {
          likedByMe.add(like.memory_id);
        }
      }
    }

    return rows.map((row) => ({
      id: row.id,
      occasionKey: row.occasion_key,
      occasionTitle: row.occasion_title,
      author: row.author_name,
      authorId: row.author_id,
      createdAt: String(row.created_at).slice(0, 10),
      created_at: row.created_at,
      updated_at: row.updated_at,
      title: row.title,
      content: row.content,
      media: (Array.isArray(row.media) ? row.media : []).map(
        (item): MemoryMediaItem => ({
          id: item.id,
          kind: item.kind,
          name: item.name,
          path: item.path,
          url: signedUrls.get(item.path) ?? '',
          ...(item.mime_type ? { mime_type: item.mime_type } : {}),
          ...(item.size !== undefined ? { size: item.size } : {}),
        }),
      ),
      likes: likeCounts.get(row.id) ?? 0,
      liked: likedByMe.has(row.id),
    }));
  }

  async list(
    accessToken: string,
    query: { occasionKey?: string; page?: string; limit?: string },
    familyId?: string,
  ): Promise<{
    memories: MemoryEntryItem[];
    total: number;
    page: number;
    limit: number;
  }> {
    const occasionKey =
      query.occasionKey !== undefined && query.occasionKey !== 'all'
        ? this.normalizeRequiredText(
            query.occasionKey,
            160,
            'Mã dịp giỗ không hợp lệ.',
          )
        : undefined;

    const hasPaging = query.page !== undefined || query.limit !== undefined;
    const page = query.page !== undefined ? Number(query.page) : 1;
    const limit = query.limit !== undefined ? Number(query.limit) : 20;
    if (
      hasPaging &&
      (!Number.isInteger(page) ||
        page < 1 ||
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 50)
    ) {
      throw new BadRequestException('Tham số phân trang không hợp lệ.');
    }

    const { client, userId } = await this.resolveCallerContext(
      accessToken,
      familyId,
    );
    let dbQuery = client
      .from('family_memories')
      .select(MEMORY_COLUMNS, { count: 'exact' })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false });

    if (occasionKey) {
      dbQuery = dbQuery.eq('occasion_key', occasionKey);
    }
    if (hasPaging) {
      const fromIndex = (page - 1) * limit;
      dbQuery = dbQuery.range(fromIndex, fromIndex + limit - 1);
    }

    const { data, count, error } = await dbQuery;
    if (error) this.fail(error);

    const rows = (data ?? []) as FamilyMemoryRow[];
    const memories = await this.hydrateMemories(client, rows, userId);
    const total = count ?? memories.length;
    return {
      memories,
      total,
      page: hasPaging ? page : 1,
      limit: hasPaging ? limit : Math.max(total, memories.length),
    };
  }

  async uploadMedia(
    accessToken: string,
    file?: UploadedMemoryFile,
    familyId?: string,
  ): Promise<MemoryMediaItem> {
    if (!file) {
      throw new BadRequestException('Vui lòng chọn tệp ảnh hoặc video.');
    }
    const isImage = ALLOWED_IMAGE_TYPES.has(file.mimetype);
    const isVideo = ALLOWED_VIDEO_TYPES.has(file.mimetype);
    if (!isImage && !isVideo) {
      throw new BadRequestException(
        'Chỉ hỗ trợ ảnh JPG, PNG, WEBP, GIF (≤5MB) hoặc video MP4, WEBM, MOV (≤25MB).',
      );
    }
    const actualSize = file.size ?? file.buffer?.length ?? 0;
    if (isImage && actualSize > MAX_IMAGE_BYTES) {
      throw new BadRequestException('Ảnh kỷ niệm không được vượt quá 5MB.');
    }
    if (isVideo && actualSize > MAX_VIDEO_BYTES) {
      throw new BadRequestException('Video kỷ niệm không được vượt quá 25MB.');
    }

    const { client, userId, familyOwnerId } = await this.resolveCallerContext(
      accessToken,
      familyId,
    );

    const ext = file.originalname.split('.').pop()?.toLowerCase() || '';
    const safeExt =
      ext.replace(/[^a-z0-9]/g, '') || (isImage ? 'jpg' : 'mp4');
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const path = `${familyOwnerId}/${userId}/${id}.${safeExt}`;

    const bucket = client.storage.from('memories');
    const { error: uploadError } = await bucket.upload(path, file.buffer, {
      contentType: file.mimetype,
      upsert: false,
    });
    if (uploadError) {
      throw new BadRequestException(uploadError.message);
    }

    const { data: signed, error: signError } = await bucket.createSignedUrl(
      path,
      SIGNED_URL_TTL_SECONDS,
    );
    if (signError || !signed) {
      throw new BadRequestException(
        'Tệp đã tải lên nhưng chưa tạo được đường dẫn xem.',
      );
    }

    return {
      id,
      kind: isImage ? 'image' : 'video',
      name: file.originalname.slice(0, 200) || `${id}.${safeExt}`,
      path,
      url: signed.signedUrl,
      mime_type: file.mimetype,
      size: actualSize,
    };
  }

  async getSignedMediaUrl(
    accessToken: string,
    rawPath: string,
    familyId?: string,
  ): Promise<{ path: string; url: string }> {
    const { client, familyOwnerId } = await this.resolveCallerContext(
      accessToken,
      familyId,
    );
    const bucket = client.storage?.from('memories');
    const baseUrl = bucket?.getPublicUrl('').data.publicUrl;
    const path = this.assertSafeFamilyPath(
      this.extractStoragePath(rawPath, baseUrl),
      familyOwnerId,
    );
    const { data, error } = await bucket.createSignedUrl(
      path,
      SIGNED_URL_TTL_SECONDS,
    );
    if (error || !data) {
      throw new NotFoundException('Không tìm thấy tệp kỷ niệm.');
    }
    return { path, url: data.signedUrl };
  }

  async create(
    accessToken: string,
    body: CreateMemoryDto,
    familyId?: string,
  ): Promise<MemoryEntryItem> {
    const occasionKey = this.normalizeRequiredText(
      body?.occasionKey,
      160,
      'Vui lòng chọn dịp giỗ.',
    );
    const occasionTitle = this.normalizeRequiredText(
      body?.occasionTitle ?? occasionKey,
      160,
      'Tên dịp giỗ không hợp lệ.',
    );
    const title = this.normalizeRequiredText(
      body?.title,
      140,
      'Vui lòng nhập tiêu đề ký ức (1–140 ký tự).',
    );
    const content = this.normalizeRequiredText(
      body?.content,
      2000,
      'Vui lòng nhập nội dung nhật ký (1–2000 ký tự).',
    );

    const { client, userId, authorName, familyOwnerId } =
      await this.resolveCallerContext(accessToken, familyId);
    const baseUrl = client.storage?.from('memories').getPublicUrl('').data
      .publicUrl;
    const media = this.sanitizeMediaList(body?.media, familyOwnerId, baseUrl);

    const { data, error } = await client
      .from('family_memories')
      .insert({
        family_owner_id: familyOwnerId,
        author_id: userId,
        author_name: authorName,
        occasion_key: occasionKey,
        occasion_title: occasionTitle,
        title,
        content,
        media,
      })
      .select(MEMORY_COLUMNS)
      .single();

    if (error) this.fail(error);
    const [hydrated] = await this.hydrateMemories(
      client,
      [data as FamilyMemoryRow],
      userId,
    );
    return hydrated;
  }

  async update(
    accessToken: string,
    id: string,
    body: UpdateMemoryDto,
    familyId?: string,
  ): Promise<MemoryEntryItem> {
    if (!id || !isUuid(id)) {
      throw new BadRequestException('Mã ký ức không hợp lệ.');
    }
    const { client, userId, familyOwnerId } = await this.resolveCallerContext(
      accessToken,
      familyId,
    );

    const patch: Record<string, unknown> = {};
    if (body?.occasionKey !== undefined) {
      patch.occasion_key = this.normalizeRequiredText(
        body.occasionKey,
        160,
        'Vui lòng chọn dịp giỗ.',
      );
      if (body.occasionTitle === undefined) {
        patch.occasion_title = patch.occasion_key;
      }
    }
    if (body?.occasionTitle !== undefined) {
      patch.occasion_title = this.normalizeRequiredText(
        body.occasionTitle,
        160,
        'Tên dịp giỗ không hợp lệ.',
      );
    }
    if (body?.title !== undefined) {
      patch.title = this.normalizeRequiredText(
        body.title,
        140,
        'Vui lòng nhập tiêu đề ký ức (1–140 ký tự).',
      );
    }
    if (body?.content !== undefined) {
      patch.content = this.normalizeRequiredText(
        body.content,
        2000,
        'Vui lòng nhập nội dung nhật ký (1–2000 ký tự).',
      );
    }
    if (body?.media !== undefined) {
      const baseUrl = client.storage?.from('memories').getPublicUrl('').data
        .publicUrl;
      patch.media = this.sanitizeMediaList(body.media, familyOwnerId, baseUrl);
    }
    if (Object.keys(patch).length === 0) {
      throw new BadRequestException('Không có thông tin cần cập nhật.');
    }

    const { data, error } = await client
      .from('family_memories')
      .update(patch)
      .eq('id', id)
      .select(MEMORY_COLUMNS)
      .maybeSingle();

    if (error) this.fail(error);
    if (!data) {
      throw new NotFoundException(
        'Không tìm thấy ký ức hoặc bạn không có quyền chỉnh sửa.',
      );
    }
    const [hydrated] = await this.hydrateMemories(
      client,
      [data as FamilyMemoryRow],
      userId,
    );
    return hydrated;
  }

  async remove(
    accessToken: string,
    id: string,
    familyId?: string,
  ): Promise<{ ok: true; id: string }> {
    if (!id || !isUuid(id)) {
      throw new BadRequestException('Mã ký ức không hợp lệ.');
    }
    const { client } = await this.resolveCallerContext(accessToken, familyId);
    const { data, error } = await client
      .from('family_memories')
      .delete()
      .eq('id', id)
      .select('id,media')
      .maybeSingle();

    if (error) this.fail(error);
    if (!data) {
      throw new NotFoundException(
        'Không tìm thấy ký ức hoặc bạn không có quyền xóa.',
      );
    }

    const row = data as { id: string; media?: StoredMemoryMediaItem[] };
    const paths = (Array.isArray(row.media) ? row.media : [])
      .map((item) => item.path)
      .filter(Boolean);
    if (paths.length > 0) {
      try {
        await client.storage?.from('memories').remove(paths);
      } catch {
        this.logger.warn(`Không thể dọn tệp lưu trữ cho ký ức ${id}.`);
      }
    }

    return { ok: true, id: row.id };
  }

  async toggleLike(
    accessToken: string,
    id: string,
    familyId?: string,
  ): Promise<{ id: string; liked: boolean; likes: number }> {
    if (!id || !isUuid(id)) {
      throw new BadRequestException('Mã ký ức không hợp lệ.');
    }
    const { client, userId, familyOwnerId } = await this.resolveCallerContext(
      accessToken,
      familyId,
    );

    const existingMemory = await client
      .from('family_memories')
      .select('id')
      .eq('id', id)
      .maybeSingle();
    if (existingMemory.error) this.fail(existingMemory.error);
    if (!existingMemory.data) {
      throw new NotFoundException('Không tìm thấy ký ức.');
    }

    const existingLike = await client
      .from('family_memory_likes')
      .select('memory_id')
      .eq('memory_id', id)
      .eq('user_id', userId)
      .maybeSingle();
    if (existingLike.error) this.fail(existingLike.error);

    let liked = false;
    if (existingLike.data) {
      const delRes = await client
        .from('family_memory_likes')
        .delete()
        .eq('memory_id', id)
        .eq('user_id', userId);
      if (delRes.error) this.fail(delRes.error);
      liked = false;
    } else {
      const insRes = await client.from('family_memory_likes').insert({
        memory_id: id,
        family_owner_id: familyOwnerId,
        user_id: userId,
      });
      if (insRes.error) this.fail(insRes.error);
      liked = true;
    }

    const countRes = await client
      .from('family_memory_likes')
      .select('user_id', { count: 'exact', head: true })
      .eq('memory_id', id);
    if (countRes.error) this.fail(countRes.error);

    return { id, liked, likes: countRes.count ?? (liked ? 1 : 0) };
  }
}
