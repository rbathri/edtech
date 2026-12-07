import pg from 'pg';

/** The query surface the lib functions need. A Pool or a PoolClient both fit. */
export type Db = Pick<pg.Pool, 'query'>;

let pool: pg.Pool | undefined;

export function db(): pg.Pool {
  if (!pool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not set. See apps/web/.env.example.');
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url) || url.includes('host=/');
    pool = new pg.Pool({ connectionString: url, max: 5, ssl: local ? undefined : { rejectUnauthorized: false } });
  }
  return pool;
}

export async function closeDb() {
  await pool?.end();
  pool = undefined;
}
