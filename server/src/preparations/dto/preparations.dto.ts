export type HouseholdResponse = '' | 'Chưa trả lời' | 'Có về' | 'Không về';

export interface MemorialTaskRow {
  id: string;
  occasion_key: string;
  title: string;
  due: string;
  done: boolean;
  assigned_to: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PreparationAssignee {
  user_id: string;
  full_name: string;
  role: 'Admin' | 'Member';
}

export interface MemorialTaskItem {
  id: string;
  occasion_key: string;
  title: string;
  due: string;
  done: boolean;
  assigned_to: string | null;
  assigned_to_name?: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface MemorialHouseholdRow {
  id: string;
  occasion_key: string;
  name: string;
  invited: boolean;
  response: string;
  people: number | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface MemorialHouseholdItem {
  id: string;
  occasion_key: string;
  name: string;
  invited: boolean;
  response: HouseholdResponse;
  people: number | '';
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateMemorialTaskDto {
  occasion_key: string;
  title: string;
  due?: string;
  done?: boolean;
  assigned_to?: string | null;
}

export interface UpdateMemorialTaskDto {
  title?: string;
  due?: string;
  done?: boolean;
  assigned_to?: string | null;
}

export interface UpdateMemorialTaskStatusDto {
  done: boolean;
}

export interface CreateMemorialHouseholdDto {
  occasion_key: string;
  name: string;
  invited?: boolean;
  response?: HouseholdResponse;
  people?: number | '' | null;
}

export interface UpdateMemorialHouseholdDto {
  name?: string;
  invited?: boolean;
  response?: HouseholdResponse;
  people?: number | '' | null;
}
