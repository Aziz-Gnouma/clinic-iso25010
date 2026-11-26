import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { UseCasesModule } from './composition/use-cases.module';
import { validateEnv } from './infrastructure/config/env.validation';
import { InfrastructureModule } from './infrastructure/infrastructure.module';
import { AdminController } from './presentation/http/admin/admin.controller';
import { AppointmentsController } from './presentation/http/appointments/appointments.controller';
import { AuthController } from './presentation/http/auth/auth.controller';
import { CatalogController } from './presentation/http/catalog/catalog.controller';
import { HealthController } from './presentation/http/health/health.controller';
import { PatientsController } from './presentation/http/patients/patients.controller';
import { PrescriptionsController } from './presentation/http/prescriptions/prescriptions.controller';
import { JwtAuthGuard, RolesGuard } from './presentation/http/shared/auth';
import { ErrorFilter } from './presentation/http/shared/error.filter';
import { LoginRateLimitGuard } from './presentation/http/shared/login-rate-limit.guard';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [{ ttl: 60_000, limit: config.getOrThrow<number>('API_RATE_LIMIT') }],
    }),
    InfrastructureModule,
    UseCasesModule,
  ],
  controllers: [
    HealthController,
    AuthController,
    PatientsController,
    AppointmentsController,
    PrescriptionsController,
    CatalogController,
    AdminController,
  ],
  providers: [
    LoginRateLimitGuard,
    // Order matters: rate limit → authenticate → authorise.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_FILTER, useClass: ErrorFilter },
  ],
})
export class AppModule {}
