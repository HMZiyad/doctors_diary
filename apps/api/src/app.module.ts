import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { JwtAuthGuard } from './common/auth/jwt-auth.guard';
import { PermissionsGuard } from './common/auth/permissions.guard';
import { RequestIdMiddleware } from './common/middleware/request-id.middleware';
import { getEnv } from './config/env';
import { DbModule } from './db/db.module';
import { AuditModule } from './modules/audit/audit.module';
import { AppointmentsModule } from './modules/appointments/appointments.module';
import { AuthModule } from './modules/auth/auth.module';
import { BillingModule } from './modules/billing/billing.module';
import { ChartModule } from './modules/chart/chart.module';
import { ClinicsModule } from './modules/clinics/clinics.module';
import { CommunicationsModule } from './modules/communications/communications.module';
import { FilesModule } from './modules/files/files.module';
import { HealthModule } from './modules/health/health.module';
import { OperationsModule } from './modules/operations/operations.module';
import { PatientsModule } from './modules/patients/patients.module';
import { PortalModule } from './modules/portal/portal.module';
import { PrescriptionsModule } from './modules/prescriptions/prescriptions.module';
import { ProceduresModule } from './modules/procedures/procedures.module';
import { ReportsModule } from './modules/reports/reports.module';
import { StorageModule } from './modules/storage/storage.module';
import { TreatmentPlansModule } from './modules/treatment-plans/treatment-plans.module';
import { UsersModule } from './modules/users/users.module';
import { VisitsModule } from './modules/visits/visits.module';

@Module({
  imports: [
    LoggerModule.forRootAsync({
      useFactory: () => {
        const env = getEnv();
        return {
          pinoHttp: {
            level: env.LOG_LEVEL,
            redact: {
              paths: [
                'req.headers.authorization',
                'req.headers.cookie',
                'req.body.password',
                'req.body.currentPassword',
                'req.body.newPassword',
                'req.body.refreshToken',
                'req.body.totpCode',
                'req.body.code',
                'req.body.token',
              ],
              censor: '[REDACTED]',
            },
            transport:
              env.NODE_ENV === 'development'
                ? {
                    target: 'pino-pretty',
                    options: { singleLine: true, colorize: true },
                  }
                : undefined,
            customProps: (req) => ({
              requestId: (req as { id?: string }).id,
            }),
          },
        };
      },
    }),
    DbModule,
    StorageModule,
    AuditModule,
    HealthModule,
    AuthModule,
    ClinicsModule,
    UsersModule,
    FilesModule,
    PatientsModule,
    ProceduresModule,
    ChartModule,
    TreatmentPlansModule,
    AppointmentsModule,
    VisitsModule,
    BillingModule,
    OperationsModule,
    ReportsModule,
    CommunicationsModule,
    PortalModule,
    PrescriptionsModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PermissionsGuard,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes('*');
  }
}
