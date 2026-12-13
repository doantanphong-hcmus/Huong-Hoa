import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { resolve } from 'node:path';
import { createObserveModule } from '@nestjs/observe';
import { AccountsModule } from './accounts/accounts.module.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { FamilyModule } from './family/family.module.js';
import { MemoriesModule } from './memories/memories.module.js';
import { PlansModule } from './plans/plans.module.js';
import { PreparationsModule } from './preparations/preparations.module.js';
import { SupabaseModule } from './supabase/supabase.module.js';

const configModule = ConfigModule.forRoot({
  isGlobal: true,
  // Prefer server/.env; also accept the shared .env at the repository root.
  envFilePath: [
    resolve(import.meta.dirname, '../.env'),
    resolve(import.meta.dirname, '../../.env'),
  ],
});

const observeAppKey = process.env.OBSERVE_APP_KEY?.trim();
const observeAppSecret = process.env.OBSERVE_APP_SECRET?.trim();
const hasObserveCredentials = Boolean(
  observeAppKey &&
    observeAppSecret &&
    observeAppKey !== 'YOUR_APP_KEY' &&
    observeAppSecret !== 'YOUR_APP_SECRET',
);

const observeSetup = hasObserveCredentials ? createObserveModule() : null;
export const ObserveInstrument = observeSetup?.ObserveInstrument;

@Module({
  imports: [
    configModule,
    ...(observeSetup
      ? [
          observeSetup.ObserveModule.forRoot({
            appKey: observeAppKey!,
            appSecret: observeAppSecret!,
            serviceId: 'server',
          }),
        ]
      : []),
    SupabaseModule,
    AuthModule,
    AccountsModule,
    FamilyModule,
    PreparationsModule,
    MemoriesModule,
    PlansModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
