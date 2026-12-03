import { Controller, Get } from '@nestjs/common';
import { HealthService } from './health.service';

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  liveness() {
    return this.healthService.getLiveness();
  }

  @Get('ready')
  readiness() {
    return this.healthService.getReadiness();
  }
}
