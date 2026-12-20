import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import type { PoolConfig } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export function hasDatabaseConfig(): boolean {
  return Boolean(
    process.env.SQL_HOST ||
      process.env.SUPABASE_DB_URL ||
      process.env.POSTGRES_URL ||
      process.env.DATABASE_URL ||
      process.env.PGHOST,
  );
}

function buildPoolConfig(): PoolConfig {
  const sharedPoolOptions: Pick<
    PoolConfig,
    'max' | 'idleTimeoutMillis' | 'connectionTimeoutMillis' | 'keepAlive' | 'keepAliveInitialDelayMillis'
  > = {
    max: 10,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 15000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000,
  };

  if (process.env.SQL_HOST) {
    return {
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      ...sharedPoolOptions,
    };
  }

  const externalConn = (
    process.env.SUPABASE_DB_URL ||
    process.env.POSTGRES_URL ||
    process.env.DATABASE_URL ||
    ''
  ).trim();

  if (externalConn) {
    const parsed = new URL(externalConn);
    const isLocalHost =
      parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    return {
      host: parsed.hostname,
      port: parsed.port ? Number(parsed.port) : 5432,
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database: parsed.pathname.replace(/^\//, '') || 'postgres',
      ssl: isLocalHost ? false : { rejectUnauthorized: false },
      ...sharedPoolOptions,
    };
  }

  return {
    host: process.env.PGHOST,
    port: process.env.PGPORT ? Number(process.env.PGPORT) : 5432,
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    database: process.env.PGDATABASE,
    ssl: process.env.PGSSLMODE === 'disable' ? false : undefined,
    ...sharedPoolOptions,
  };
}

function isExpectedIdleDisconnect(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const errObj = err as { code?: unknown; message?: unknown };
  const code = typeof errObj.code === 'string' ? errObj.code : '';
  const message = typeof errObj.message === 'string' ? errObj.message : '';
  if (['ECONNRESET', 'EPIPE', 'ETIMEDOUT', '57P01', '57P02', '57P03'].includes(code)) {
    return true;
  }
  return (
    message.includes('Connection terminated') ||
    message.includes('terminating connection due to administrator command') ||
    message.includes('Client has encountered a connection error')
  );
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());

    global._postgresPool.on('error', (err) => {
      if (isExpectedIdleDisconnect(err)) {
        console.warn(
          '[db] Idle SQL pool connection was closed remotely; pool will reconnect lazily on next query.',
        );
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      console.error('SQL pool client error:', message);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();

export const db = drizzle(pool, { schema });
