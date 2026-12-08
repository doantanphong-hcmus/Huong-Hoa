import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthService } from './auth.service.js';
import { extractBearerToken } from './bearer-token.js';
export const AdminOnly = () => SetMetadata('familyAdminOnly', true);
@Injectable()
export class FamilyAccessGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly reflector: Reflector,
  ) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context
      .switchToHttp()
      .getRequest<{ method: string; headers: { authorization?: string } }>();
    const { user } = await this.auth.getSessionUser(
      extractBearerToken(req.headers.authorization),
    );
    const adminOnly =
      this.reflector.getAllAndOverride<boolean>('familyAdminOnly', [
        context.getHandler(),
        context.getClass(),
      ]) ?? req.method !== 'GET';
    if (adminOnly && user.role !== 'Admin')
      throw new ForbiddenException('Chỉ Admin được thực hiện thao tác này.');
    return true;
  }
}
