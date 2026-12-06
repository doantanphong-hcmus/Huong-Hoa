import { UnauthorizedException } from '@nestjs/common';

export function extractBearerToken(authorization?: string): string {
  if (!authorization) {
    throw new UnauthorizedException('Thiếu token xác thực.');
  }
  const [scheme, token] = authorization.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token?.trim()) {
    throw new UnauthorizedException('Token xác thực không hợp lệ.');
  }
  return token.trim();
}

