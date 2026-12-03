import { HttpStatus, Injectable, OnModuleDestroy } from '@nestjs/common';
import { ListBucketsCommand, S3Client } from '@aws-sdk/client-s3';
import { ERROR_CODES } from '@dental-crm/shared';
import Redis from 'ioredis';
import { getEnv } from '../../config/env';
import { DbService } from '../../db/db.service';
import { AppException } from '../../common/filters/http-exception.filter';

export interface DependencyCheckResult {
  status: 'up' | 'down';
  latencyMs?: number;
  error?: string;
}

@Injectable()
export class HealthService implements OnModuleDestroy {
  private readonly redis: Redis;
  private readonly s3: S3Client;

  constructor(private readonly dbService: DbService) {
    const env = getEnv();
    this.redis = new Redis(env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 3_000,
    });
    this.s3 = new S3Client({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      forcePathStyle: true,
      credentials: {
        accessKeyId: env.S3_ACCESS_KEY,
        secretAccessKey: env.S3_SECRET_KEY,
      },
    });
  }

  getLiveness() {
    return {
      status: 'ok' as const,
      service: 'dental-crm-api',
      uptimeSec: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  async getReadiness() {
    const [db, redis, storage] = await Promise.all([
      this.checkDb(),
      this.checkRedis(),
      this.checkStorage(),
    ]);

    const checks = { db, redis, storage };
    const allUp = Object.values(checks).every((c) => c.status === 'up');

    const payload = {
      status: allUp ? ('ready' as const) : ('degraded' as const),
      checks,
      timestamp: new Date().toISOString(),
    };

    if (!allUp) {
      throw new AppException(
        ERROR_CODES.SERVICE_UNAVAILABLE,
        'One or more backing services are unavailable.',
        HttpStatus.SERVICE_UNAVAILABLE,
        [checks],
      );
    }

    return payload;
  }

  private async checkDb(): Promise<DependencyCheckResult> {
    const start = Date.now();
    try {
      await this.dbService.ping();
      return { status: 'up', latencyMs: Date.now() - start };
    } catch (err) {
      return {
        status: 'down',
        error: err instanceof Error ? err.message : 'Database unreachable',
      };
    }
  }

  private async checkRedis(): Promise<DependencyCheckResult> {
    const start = Date.now();
    try {
      if (this.redis.status === 'wait') {
        await this.redis.connect();
      }
      const pong = await this.redis.ping();
      if (pong !== 'PONG') {
        throw new Error(`Unexpected Redis PING response: ${pong}`);
      }
      return { status: 'up', latencyMs: Date.now() - start };
    } catch (err) {
      return {
        status: 'down',
        error: err instanceof Error ? err.message : 'Redis unreachable',
      };
    }
  }

  private async checkStorage(): Promise<DependencyCheckResult> {
    const start = Date.now();
    try {
      await this.s3.send(new ListBucketsCommand({}));
      return { status: 'up', latencyMs: Date.now() - start };
    } catch (err) {
      return {
        status: 'down',
        error: err instanceof Error ? err.message : 'Object storage unreachable',
      };
    }
  }

  async onModuleDestroy(): Promise<void> {
    this.redis.disconnect();
    this.s3.destroy();
  }
}
