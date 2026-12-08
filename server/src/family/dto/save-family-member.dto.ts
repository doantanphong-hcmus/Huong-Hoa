export interface FamilyMemberRecord {
  id: string;
  name: string;
  role: string;
  generation: number;
  birth_year: number | null;
  death_year: number | null;
  southern_rank: string | null;
  father_id: string | null;
  mother_id: string | null;
  spouse_id: string | null;
  death_lunar_year?: number | null;
  death_lunar_leap?: boolean;
  leap_policy?: 'regular' | 'leap' | 'both';
  eve_worship_time?: string;
  lunar_day: number | null;
  lunar_month: number | null;
  default_worship_time: string | null;
  favorite_foods: string[];
  honorific: string | null;
  portrait_url: string | null;
  biography: string;
  grave_location: string;
  grave_map_url: string | null;
  is_hidden: boolean;
}

export type SaveFamilyMemberDto = Omit<
  FamilyMemberRecord,
  'id' | 'is_hidden'
> & {
  id?: string;
  is_hidden?: boolean;
};

export interface SetVisibilityDto {
  hidden: boolean;
}
