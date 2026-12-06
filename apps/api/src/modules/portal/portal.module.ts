import { Module } from '@nestjs/common';
import { MailerService } from '../../common/security/mailer';
import { AppointmentsModule } from '../appointments/appointments.module';
import { BillingModule } from '../billing/billing.module';
import { CommunicationsModule } from '../communications/communications.module';
import { FilesModule } from '../files/files.module';
import { PatientsModule } from '../patients/patients.module';
import { PrescriptionsModule } from '../prescriptions/prescriptions.module';
import { TreatmentPlansModule } from '../treatment-plans/treatment-plans.module';
import { VisitsModule } from '../visits/visits.module';
import { PortalAuthGuard } from './portal-auth.guard';
import { PortalController } from './portal.controller';
import { PortalService } from './portal.service';

@Module({
  imports: [
    AppointmentsModule,
    BillingModule,
    CommunicationsModule,
    FilesModule,
    PatientsModule,
    PrescriptionsModule,
    TreatmentPlansModule,
    VisitsModule,
  ],
  controllers: [PortalController],
  providers: [PortalService, PortalAuthGuard, MailerService],
})
export class PortalModule {}
