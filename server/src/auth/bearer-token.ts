import { BadRequestException, UnauthorizedException } from '@nestjs/common';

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


const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

/** Gia đình đang chọn (header x-family-id). Không có header thì DB tự chọn khi tài khoản chỉ thuộc một gia đình. */
export function familyIdFrom(header?: string): string | undefined {
  if (!header) return undefined;
  if (!isUuid(header))
    throw new BadRequestException('Mã gia đình không hợp lệ.');
  return header;
}
