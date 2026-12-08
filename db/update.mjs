// SQL for a database that already has students: the safe-to-repeat schema additions at the end of schema.sql,
// then the curriculum pack (upserts only). Paste the output into the Supabase SQL Editor and run it.
// Usage: node db/update.mjs [packDir] > update.sql
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const MARK = '-- ---------- rich lessons, formula sheets and question tiers';
const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
const at = schema.indexOf(MARK);
if (at < 0) throw new Error('migration marker not found in schema.sql');
const seed = execFileSync(process.execPath, [new URL('./seed.mjs', import.meta.url).pathname, process.argv[2] ?? 'content/packs/maths-srf'], { encoding: 'utf8', maxBuffer: 64 << 20 });
console.log(`-- Update for a live database: lessons, formula sheets and question tiers. Safe to run more than once.\n${schema.slice(at)}\n${seed}`);
