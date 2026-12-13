import { Module } from '@nestjs/common';
import { FamilyController } from './family.controller.js';
import { FamilyService } from './family.service.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [AuthModule],
  controllers: [FamilyController],
  providers: [FamilyService],
})
export class FamilyModule {}

