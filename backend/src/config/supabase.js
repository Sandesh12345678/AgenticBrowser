import { createClient } from '@supabase/supabase-js';
import pg from 'pg';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables from backend or root .env
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_ANON_KEY || '';
const databaseUrl = process.env.DATABASE_URL || '';

export let supabase = null;
export let isSupabaseConfigured = false;

// Check if credentials are placeholders or actually configured
if (supabaseUrl && supabaseKey && !supabaseUrl.includes('xyzcompany') && !supabaseUrl.includes('your-project-id')) {
  try {
    supabase = createClient(supabaseUrl, supabaseKey);
    isSupabaseConfigured = true;
    console.log('✅ Supabase Client initialized with URL:', supabaseUrl);
  } catch (err) {
    console.warn('⚠️ Supabase client failed to initialize:', err.message);
  }
} else {
  console.log('ℹ️ Supabase credentials not set or using dummy values. Running with resilient local memory store.');
}

// PostgreSQL connection pool (optional direct SQL access)
export const pool = new pg.Pool({
  connectionString: databaseUrl,
  ssl: databaseUrl.includes('supabase.co') ? { rejectUnauthorized: false } : false
});

pool.on('error', (err) => {
  // Gracefully handle connection error when offline or db url is template
  if (process.env.NODE_ENV !== 'test') {
    // suppress fatal crash so browser still runs
  }
});
