import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { FamilyAccessGuard } from './family-access.guard.js';

@Module({
  controllers: [AuthController],
  providers: [AuthService, FamilyAccessGuard],
  exports: [AuthService, FamilyAccessGuard],
})
export class AuthModule {}

