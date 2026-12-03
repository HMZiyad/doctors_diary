import { Module } from '@nestjs/common';
import { TreatmentPlansModule } from '../treatment-plans/treatment-plans.module';
import { VisitsController } from './visits.controller';
import { VisitsService } from './visits.service';

@Module({
  imports: [TreatmentPlansModule],
  controllers: [VisitsController],
  providers: [VisitsService],
  exports: [VisitsService],
})
export class VisitsModule {}
