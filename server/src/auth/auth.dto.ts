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

export interface AuthUser {
  role: 'Admin' | 'Member';
  family_owner_id: string;
  id: string;
  email: string | null;
  full_name: string | null;
}

export interface InvitationDto {
  token_hash?: string;
  access_token?: string;
  refresh_token?: string;
}

export interface ActivateDto {
  access_token: string;
  refresh_token: string;
  password: string;
}

export interface AuthSessionResponse {
  access_token: string;
  refresh_token: string;
  expires_at: number | null;
  user: AuthUser;
}
