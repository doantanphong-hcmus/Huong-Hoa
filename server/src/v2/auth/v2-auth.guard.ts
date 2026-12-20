import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { extractBearerToken } from '../../auth/bearer-token.js';
import { throwV2Error } from '../common/v2-errors.js';
import type { V2AuthContext } from './v2-auth.dto.js';
import { V2AuthService } from './v2-auth.service.js';

export interface V2Request {
  headers: { authorization?: string };
  v2Auth?: V2AuthContext;
}

export const CurrentV2Auth = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): V2AuthContext => {
    const req = ctx.switchToHttp().getRequest<V2Request>();
    if (!req.v2Auth) {
      throwV2Error(HttpStatus.UNAUTHORIZED, 'Chưa xác thực người dùng.', {
        code: 'UNAUTHORIZED',
      });
    }
    return req.v2Auth;
  },
);

@Injectable()
export class V2AuthGuard implements CanActivate {
  constructor(private readonly authService: V2AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<V2Request>();
    const token = extractBearerToken(req.headers.authorization);
    req.v2Auth = await this.authService.verifyAccessToken(token);
    return true;
  }
}
