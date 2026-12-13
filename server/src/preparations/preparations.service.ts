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

    return {
      tasks: ((tasksRes.data ?? []) as MemorialTaskRow[]).map(mapMemorialTask),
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
    return mapMemorialTask(data as MemorialTaskRow);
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
    return mapMemorialTask(data as MemorialTaskRow);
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
    return mapMemorialTask(data as MemorialTaskRow);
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
