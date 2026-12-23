export interface V2SignupDto {
  full_name?: string;
  email?: string;
  password?: string;
  confirm_password?: string;
}

export interface V2VerifyOtpDto {
  email?: string;
  otp?: string;
}

export interface V2ResendOtpDto {
  email?: string;
  purpose?: 'signup' | 'reset_password';
}

export interface V2LoginDto {
  email?: string;
  password?: string;
}

export interface V2ForgotPasswordDto {
  email?: string;
}

export interface V2ResetPasswordDto {
  email?: string;
  otp?: string;
  password?: string;
  confirm_password?: string;
}

export interface V2ChangePasswordDto {
  current_password?: string;
  password?: string;
  confirm_password?: string;
}

export interface V2RefreshDto {
  refresh_token?: string;
}

export interface V2UpdateProfileDto {
  full_name?: string;
  phone?: string | null;
  avatar_path?: string | null;
}

export interface V2UserDto {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  avatar_path: string | null;
  must_change_password: boolean;
  email_verified_at: string | null;
  ui_preferences: {
    elderlyMode?: boolean;
    highContrast?: boolean;
  };
}

export interface V2SessionDto {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  user: V2UserDto;
}

export interface V2AuthContext {
  user: V2UserDto;
  sessionId: string;
  exp: number;
}
