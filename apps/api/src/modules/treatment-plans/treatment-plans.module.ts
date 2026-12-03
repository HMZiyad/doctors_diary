import { Module } from '@nestjs/common';
import { ChartModule } from '../chart/chart.module';
import { FilesModule } from '../files/files.module';
import { TreatmentPlansController } from './treatment-plans.controller';
import { TreatmentPlansService } from './treatment-plans.service';

@Module({
  imports: [ChartModule, FilesModule],
  controllers: [TreatmentPlansController],
  providers: [TreatmentPlansService],
  exports: [TreatmentPlansService],
})
export class TreatmentPlansModule {}
