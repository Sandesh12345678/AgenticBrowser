import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  console.error('DATABASE_URL is not set in .env');
  process.exit(1);
}

const pool = new pg.Pool({
  connectionString: databaseUrl,
  ssl: { rejectUnauthorized: false }
});

async function runMigration() {
  console.log('Connecting to PostgreSQL database at:', databaseUrl.split('@')[1] || 'remote');
  const client = await pool.connect();
  try {
    const schemaPath = path.resolve(__dirname, '../supabase/schema.sql');
    console.log('Reading schema file:', schemaPath);
    const sql = fs.readFileSync(schemaPath, 'utf8');

    console.log('Executing schema migration...');
    await client.query(sql);

    // Refresh PostgREST schema cache so Supabase API sees the new tables immediately
    console.log('Reloading PostgREST schema cache...');
    try {
      await client.query("NOTIFY pgrst, 'reload schema'");
    } catch (e) {
      console.warn('Could not notify pgrst:', e.message);
    }

    console.log('✅ Database migration executed successfully!');

    // Verify tables
    const res = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public'
      ORDER BY table_name
    `);
    console.log('Active public tables:', res.rows.map(r => r.table_name));

  } catch (err) {
    console.error('❌ Migration failed:', err);
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration();
