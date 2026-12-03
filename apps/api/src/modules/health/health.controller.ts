import { Controller, Get } from '@nestjs/common';
import { Public } from '../../common/auth/decorators';
import { HealthService } from './health.service';

@Public()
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
