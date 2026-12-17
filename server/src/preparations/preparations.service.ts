import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isUuid } from '../auth/bearer-token.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import type {
  CreateMemorialHouseholdDto,
  CreateMemorialTaskDto,
  HouseholdResponse,
  MemorialHouseholdItem,
  MemorialHouseholdRow,
  MemorialTaskItem,
  MemorialTaskRow,
  PreparationAssignee,
  UpdateMemorialHouseholdDto,
  UpdateMemorialTaskDto,
  UpdateMemorialTaskStatusDto,
} from './dto/preparations.dto.js';
import {
  mapMemorialHousehold,
  mapMemorialTask,
} from './preparations.mapper.js';

const TASK_COLUMNS =
  'id,occasion_key,title,due,done,assigned_to,created_by,created_at,updated_at';
const HOUSEHOLD_COLUMNS =
  'id,occasion_key,name,invited,response,people,created_by,created_at,updated_at';
const ALLOWED_RESPONSES = new Set<HouseholdResponse>([
  '',
  'Chưa trả lời',
  'Có về',
  'Không về',
]);

@Injectable()
export class PreparationsService {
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

  private normalizeDue(value: unknown): string {
    if (value === undefined || value === null) return '';
    if (typeof value !== 'string') {
      throw new BadRequestException('Hạn làm không hợp lệ.');
    }
    const trimmed = value.trim();
    if (trimmed.length > 30) {
      throw new BadRequestException('Hạn làm tối đa 30 ký tự.');
    }
    return trimmed;
  }

  private assertId(id: string, message: string): string {
    if (!id || !isUuid(id)) throw new BadRequestException(message);
    return id;
  }

  private validateHouseholdResponseAndPeople(
    response: HouseholdResponse,
    people: number | '' | null | undefined,
  ): { response: HouseholdResponse; people: number | null } {
    if (!ALLOWED_RESPONSES.has(response)) {
      throw new BadRequestException('Trạng thái phản hồi không hợp lệ.');
    }
    if (response !== 'Có về') {
      return { response, people: null };
    }
    if (people === undefined || people === null || people === '') {
      throw new BadRequestException(
        'Số người tham dự phải từ 1 đến 50 khi phản hồi "Có về".',
      );
    }
    const parsed = Number(people);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 50) {
      throw new BadRequestException('Số người tham dự phải từ 1 đến 50.');
    }
    return { response, people: parsed };
  }

  private displayNameFromAuthUser(user?: {
    email?: string | null;
    user_metadata?: Record<string, unknown> | null;
  } | null): string {
    const rawName = user?.user_metadata?.full_name;
    if (typeof rawName === 'string' && rawName.trim()) return rawName.trim();
    const localPart = user?.email?.split('@')[0]?.trim();
    if (localPart) return localPart;
    return 'Thành viên';
  }

  private async resolveAssigneeNames(
    userIds: Array<string | null | undefined>,
  ): Promise<Map<string, string>> {
    const uniqueIds = Array.from(
      new Set(userIds.filter((value): value is string => Boolean(value))),
    );
    const names = new Map<string, string>();
    if (
      uniqueIds.length === 0 ||
      typeof this.supabaseService?.createAdminClient !== 'function'
    ) {
      return names;
    }
    try {
      const admin = this.supabaseService.createAdminClient();
      if (typeof admin?.auth?.admin?.getUserById !== 'function') return names;
      const results = await Promise.all(
        uniqueIds.map(async (uid) => {
          const { data } = await admin.auth.admin.getUserById(uid);
          return [uid, this.displayNameFromAuthUser(data?.user)] as const;
        }),
      );
      for (const [uid, name] of results) names.set(uid, name);
    } catch {
      return names;
    }
    return names;
  }

  async listAssignees(
    accessToken: string,
    familyId?: string,
  ): Promise<PreparationAssignee[]> {
    const userClient = this.supabaseService.createUserClient(
      accessToken,
      familyId,
    );
    const { data: access, error: accessError } =
      await userClient.rpc('get_family_access');
    if (accessError || !access?.family_owner_id) {
      throw new ForbiddenException(
        accessError?.message ?? 'Tài khoản chưa được cấp quyền gia đình.',
      );
    }
    const familyOwnerId = access.family_owner_id as string;
    const admin = this.supabaseService.createAdminClient();
    const { data: accounts, error: accountsError } = await admin
      .from('family_accounts')
      .select('user_id,role,is_locked')
      .eq('family_owner_id', familyOwnerId)
      .eq('is_locked', false);

    if (accountsError) this.fail(accountsError);
    const rows = (accounts ?? []) as Array<{
      user_id: string;
      role: 'Admin' | 'Member';
      is_locked: boolean;
    }>;

    const names = await this.resolveAssigneeNames(rows.map((r) => r.user_id));
    return rows
      .map((row) => ({
        user_id: row.user_id,
        full_name: names.get(row.user_id) ?? 'Thành viên',
        role: row.role,
      }))
      .sort((a, b) => a.full_name.localeCompare(b.full_name, 'vi'));
  }

  private async resolveAdminFamilyId(
    client: ReturnType<SupabaseService['createUserClient']>,
  ): Promise<string> {
    const { data, error } = await client.rpc('get_family_access');
    if (error || !data?.family_owner_id) {
      throw new ForbiddenException(
        error?.message ?? 'Tài khoản chưa được cấp quyền gia đình.',
      );
    }
    if (data.role !== 'Admin') {
      throw new ForbiddenException('Chỉ Admin được thực hiện thao tác này.');
    }
    return data.family_owner_id as string;
  }

  async list(
    accessToken: string,
    occasionKey?: string,
    familyId?: string,
  ): Promise<{ tasks: MemorialTaskItem[]; households: MemorialHouseholdItem[] }> {
    const cleanOccasion =
      occasionKey !== undefined
        ? this.normalizeRequiredText(
            occasionKey,
            160,
            'Mã dịp giỗ không hợp lệ.',
          )
        : undefined;

    const client = this.supabaseService.createUserClient(accessToken, familyId);
    let tasksQuery = client
      .from('memorial_tasks')
      .select(TASK_COLUMNS)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true });
    let householdsQuery = client
      .from('memorial_households')
      .select(HOUSEHOLD_COLUMNS)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true });

    if (cleanOccasion) {
      tasksQuery = tasksQuery.eq('occasion_key', cleanOccasion);
      householdsQuery = householdsQuery.eq('occasion_key', cleanOccasion);
    }

    const [tasksRes, householdsRes] = await Promise.all([
      tasksQuery,
      householdsQuery,
    ]);
    if (tasksRes.error) this.fail(tasksRes.error);
    if (householdsRes.error) this.fail(householdsRes.error);

    const taskRows = (tasksRes.data ?? []) as MemorialTaskRow[];
    const assigneeNames = await this.resolveAssigneeNames(
      taskRows.map((row) => row.assigned_to),
    );

    return {
      tasks: taskRows.map((row) => mapMemorialTask(row, assigneeNames)),
      households: ((householdsRes.data ?? []) as MemorialHouseholdRow[]).map(
        mapMemorialHousehold,
      ),
    };
  }

  async createTask(
    accessToken: string,
    body: CreateMemorialTaskDto,
    familyId?: string,
  ): Promise<MemorialTaskItem> {
    const occasionKey = this.normalizeRequiredText(
      body?.occasion_key,
      160,
      'Vui lòng chọn dịp giỗ hợp lệ.',
    );
    const title = this.normalizeRequiredText(
      body?.title,
      120,
      'Vui lòng nhập tên công việc (1–120 ký tự).',
    );
    const due = this.normalizeDue(body?.due);
    if (body?.done !== undefined && typeof body.done !== 'boolean') {
      throw new BadRequestException('Trạng thái công việc không hợp lệ.');
    }
    if (
      body?.assigned_to !== undefined &&
      body.assigned_to !== null &&
      !isUuid(body.assigned_to)
    ) {
      throw new BadRequestException('Mã người được giao việc không hợp lệ.');
    }

    const client = this.supabaseService.createUserClient(accessToken, familyId);
    const familyOwnerId = await this.resolveAdminFamilyId(client);

    const { data, error } = await client
      .from('memorial_tasks')
      .insert({
        family_owner_id: familyOwnerId,
        occasion_key: occasionKey,
        title,
        due,
        done: body?.done ?? false,
        assigned_to: body?.assigned_to ?? null,
      })
      .select(TASK_COLUMNS)
      .single();

    if (error) this.fail(error);
    const row = data as MemorialTaskRow;
    const names = await this.resolveAssigneeNames([row.assigned_to]);
    return mapMemorialTask(row, names);
  }

  async updateTask(
    accessToken: string,
    id: string,
    body: UpdateMemorialTaskDto,
    familyId?: string,
  ): Promise<MemorialTaskItem> {
    this.assertId(id, 'Mã công việc không hợp lệ.');
    const patch: Record<string, unknown> = {};
    if (body?.title !== undefined) {
      patch.title = this.normalizeRequiredText(
        body.title,
        120,
        'Vui lòng nhập tên công việc (1–120 ký tự).',
      );
    }
    if (body?.due !== undefined) {
      patch.due = this.normalizeDue(body.due);
    }
    if (body?.done !== undefined) {
      if (typeof body.done !== 'boolean') {
        throw new BadRequestException('Trạng thái công việc không hợp lệ.');
      }
      patch.done = body.done;
    }
    if (body?.assigned_to !== undefined) {
      if (body.assigned_to !== null && !isUuid(body.assigned_to)) {
        throw new BadRequestException('Mã người được giao việc không hợp lệ.');
      }
      patch.assigned_to = body.assigned_to;
    }
    if (Object.keys(patch).length === 0) {
      throw new BadRequestException('Không có thông tin cần cập nhật.');
    }

    const client = this.supabaseService.createUserClient(accessToken, familyId);
    const { data, error } = await client
      .from('memorial_tasks')
      .update(patch)
      .eq('id', id)
      .select(TASK_COLUMNS)
      .maybeSingle();

    if (error) this.fail(error);
    if (!data) throw new NotFoundException('Không tìm thấy công việc.');
    const row = data as MemorialTaskRow;
    const names = await this.resolveAssigneeNames([row.assigned_to]);
    return mapMemorialTask(row, names);
  }

  async updateTaskStatus(
    accessToken: string,
    id: string,
    body: UpdateMemorialTaskStatusDto,
    familyId?: string,
  ): Promise<MemorialTaskItem> {
    this.assertId(id, 'Mã công việc không hợp lệ.');
    if (typeof body?.done !== 'boolean') {
      throw new BadRequestException('Trạng thái hoàn thành phải là boolean.');
    }

    const client = this.supabaseService.createUserClient(accessToken, familyId);
    const { data, error } = await client
      .from('memorial_tasks')
      .update({ done: body.done })
      .eq('id', id)
      .select(TASK_COLUMNS)
      .maybeSingle();

    if (error) this.fail(error);
    if (!data) throw new NotFoundException('Không tìm thấy công việc.');
    const row = data as MemorialTaskRow;
    const names = await this.resolveAssigneeNames([row.assigned_to]);
    return mapMemorialTask(row, names);
  }

  async deleteTask(
    accessToken: string,
    id: string,
    familyId?: string,
  ): Promise<{ ok: true; id: string }> {
    this.assertId(id, 'Mã công việc không hợp lệ.');
    const client = this.supabaseService.createUserClient(accessToken, familyId);
    const { data, error } = await client
      .from('memorial_tasks')
      .delete()
      .eq('id', id)
      .select('id')
      .maybeSingle();

    if (error) this.fail(error);
    if (!data) throw new NotFoundException('Không tìm thấy công việc.');
    return { ok: true, id: (data as { id: string }).id };
  }

  async createHousehold(
    accessToken: string,
    body: CreateMemorialHouseholdDto,
    familyId?: string,
  ): Promise<MemorialHouseholdItem> {
    const occasionKey = this.normalizeRequiredText(
      body?.occasion_key,
      160,
      'Vui lòng chọn dịp giỗ hợp lệ.',
    );
    const name = this.normalizeRequiredText(
      body?.name,
      100,
      'Vui lòng nhập tên hộ gia đình (1–100 ký tự).',
    );
    if (body?.invited !== undefined && typeof body.invited !== 'boolean') {
      throw new BadRequestException('Trạng thái đã mời không hợp lệ.');
    }
    const { response, people } = this.validateHouseholdResponseAndPeople(
      body?.response ?? '',
      body?.people,
    );

    const client = this.supabaseService.createUserClient(accessToken, familyId);
    const familyOwnerId = await this.resolveAdminFamilyId(client);

    const { data, error } = await client
      .from('memorial_households')
      .insert({
        family_owner_id: familyOwnerId,
        occasion_key: occasionKey,
        name,
        invited: body?.invited ?? false,
        response,
        people,
      })
      .select(HOUSEHOLD_COLUMNS)
      .single();

    if (error) this.fail(error);
    return mapMemorialHousehold(data as MemorialHouseholdRow);
  }

  async updateHousehold(
    accessToken: string,
    id: string,
    body: UpdateMemorialHouseholdDto,
    familyId?: string,
  ): Promise<MemorialHouseholdItem> {
    this.assertId(id, 'Mã hộ gia đình không hợp lệ.');
    const patch: Record<string, unknown> = {};
    if (body?.name !== undefined) {
      patch.name = this.normalizeRequiredText(
        body.name,
        100,
        'Vui lòng nhập tên hộ gia đình (1–100 ký tự).',
      );
    }
    if (body?.invited !== undefined) {
      if (typeof body.invited !== 'boolean') {
        throw new BadRequestException('Trạng thái đã mời không hợp lệ.');
      }
      patch.invited = body.invited;
    }

    const client = this.supabaseService.createUserClient(accessToken, familyId);
    if (body?.response !== undefined || body?.people !== undefined) {
      let effectiveResponse = body.response;
      if (effectiveResponse === undefined) {
        const current = await client
          .from('memorial_households')
          .select('response')
          .eq('id', id)
          .maybeSingle();
        if (current.error) this.fail(current.error);
        if (!current.data) {
          throw new NotFoundException('Không tìm thấy hộ gia đình.');
        }
        effectiveResponse = (current.data as { response: HouseholdResponse })
          .response;
      }
      const normalized = this.validateHouseholdResponseAndPeople(
        effectiveResponse,
        body.people,
      );
      patch.response = normalized.response;
      patch.people = normalized.people;
    }

    if (Object.keys(patch).length === 0) {
      throw new BadRequestException('Không có thông tin cần cập nhật.');
    }

    const { data, error } = await client
      .from('memorial_households')
      .update(patch)
      .eq('id', id)
      .select(HOUSEHOLD_COLUMNS)
      .maybeSingle();

    if (error) this.fail(error);
    if (!data) throw new NotFoundException('Không tìm thấy hộ gia đình.');
    return mapMemorialHousehold(data as MemorialHouseholdRow);
  }

  async deleteHousehold(
    accessToken: string,
    id: string,
    familyId?: string,
  ): Promise<{ ok: true; id: string }> {
    this.assertId(id, 'Mã hộ gia đình không hợp lệ.');
    const client = this.supabaseService.createUserClient(accessToken, familyId);
    const { data, error } = await client
      .from('memorial_households')
      .delete()
      .eq('id', id)
      .select('id')
      .maybeSingle();

    if (error) this.fail(error);
    if (!data) throw new NotFoundException('Không tìm thấy hộ gia đình.');
    return { ok: true, id: (data as { id: string }).id };
  }
}
