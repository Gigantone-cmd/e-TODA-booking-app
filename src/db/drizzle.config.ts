import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const sqlHost = process.env.SQL_HOST;
const sqlDbName = process.env.SQL_DB_NAME;
const user = process.env.SQL_ADMIN_USER;
const password = process.env.SQL_ADMIN_PASSWORD;
const externalDbUrl = (
  process.env.SUPABASE_DB_URL ||
  process.env.POSTGRES_URL ||
  process.env.DATABASE_URL ||
  ''
).trim();

if (!sqlHost && !externalDbUrl) {
  throw new Error(
    'SQL_HOST (Cloud SQL) or DATABASE_URL / SUPABASE_DB_URL must be set in environment variables.',
  );
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: sqlHost
    ? {
        host: sqlHost,
        user: user || '',
        password: password || '',
        database: sqlDbName || '',
        ssl: false,
      }
    : {
        url: externalDbUrl,
      },
  verbose: true,
});
