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
  id: string;
  email: string | null;
  full_name: string | null;
}

export interface AuthSessionResponse {
  access_token: string;
  refresh_token: string;
  expires_at: number | null;
  user: AuthUser;
}

