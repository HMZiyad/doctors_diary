import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import { Pool } from 'pg';
import { getEnv } from '../config/env';
import * as schema from './schema';

export type AppDatabase = NodePgDatabase<typeof schema>;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class DbService implements OnModuleDestroy {
  private readonly pool: Pool;
  public readonly db: AppDatabase;

  constructor() {
    const env = getEnv();
    this.pool = new Pool({
      connectionString: env.DATABASE_URL,
      max: 20,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
    this.db = drizzle(this.pool, { schema });
  }

  /**
   * Executes database operations inside a transaction scoped strictly to a clinic.
   * Sets PostgreSQL's `app.current_clinic_id` and switches to the non-superuser
   * `dental_app` role so Row-Level Security policies are enforced at the DB level.
   */
  async withClinic<T>(clinicId: string, fn: (tx: AppDatabase) => Promise<T>): Promise<T> {
    if (!UUID_REGEX.test(clinicId)) {
      throw new Error('Invalid clinicId UUID provided to withClinic');
    }

    return this.db.transaction(async (tx) => {
      await tx.execute(sql`SET LOCAL ROLE dental_app`);
      await tx.execute(sql`SELECT set_config('app.current_clinic_id', ${clinicId}, true)`);
      return fn(tx as unknown as AppDatabase);
    });
  }

  /**
   * Pre-authentication transaction helper for global lookups (login by email,
   * clinic onboarding registration, refresh-token or reset-token resolution)
   * before a clinicId is known. Never use for tenant-scoped business queries.
   */
  async withSystemAuth<T>(fn: (tx: AppDatabase) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => fn(tx as unknown as AppDatabase));
  }

  async ping(): Promise<boolean> {
    const result = await this.pool.query('SELECT 1 AS ok');
    return result.rows[0]?.ok === 1;
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
