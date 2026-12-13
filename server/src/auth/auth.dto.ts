export interface LoginDto {
  email: string;
  password: string;
}

export interface RegisterDto extends LoginDto {
  name: string;
}

export interface RefreshTokenDto {
  refresh_token: string;
}

export interface FamilyAccess {
  role: 'Admin' | 'Member';
  /** Id of the active family (kept under its S2-02 name). */
  family_owner_id: string;
  family_name: string;
  plan: 'small' | 'big' | 'payg';
  member_limit: number | null;
}

/** Family fields are present only once a family is chosen (x-family-id). */
export interface AuthUser extends Partial<FamilyAccess> {
  id: string;
  email: string | null;
  full_name: string | null;
  must_change_password: boolean;
}

export interface ChangePasswordDto {
  password: string;
}

export interface AuthSessionResponse {
  access_token: string;
  refresh_token: string;
  expires_at: number | null;
  user: AuthUser;
}
