import { Worker } from 'bullmq';
import Redis from 'ioredis';
import pino from 'pino';
import { getEnv } from './config/env';

async function bootstrapWorker(): Promise<void> {
  const env = getEnv();
  const logger = pino({
    level: env.LOG_LEVEL,
    base: { service: 'dental-crm-worker' },
    transport:
      env.NODE_ENV === 'development'
        ? { target: 'pino-pretty', options: { singleLine: true, colorize: true } }
        : undefined,
  });

  const connection = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
  });

  const worker = new Worker(
    'system-maintenance',
    async (job) => {
      logger.info({ jobId: job.id, name: job.name }, 'Processed maintenance job');
      return { ok: true };
    },
    { connection },
  );

  const reminderWorker = new Worker(
    'communications-reminders',
    async (job) => {
      logger.info(
        { jobId: job.id, name: job.name, data: job.data },
        'Processed communications reminder job',
      );
      return { ok: true };
    },
    { connection },
  );

  worker.on('ready', () => {
    logger.info('BullMQ worker connected and ready');
  });

  worker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err: err.message }, 'BullMQ maintenance job failed');
  });

  reminderWorker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err: err.message }, 'BullMQ reminder job failed');
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down worker gracefully');
    await Promise.all([worker.close(), reminderWorker.close()]);
    await connection.quit();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrapWorker().catch((err: unknown) => {
  console.error('Fatal worker startup error:', err);
  process.exit(1);
});
