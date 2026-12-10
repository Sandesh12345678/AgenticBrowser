-- ========================================================
-- Supabase PostgreSQL Schema for AI-Browser (PERN Architecture)
-- ========================================================

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 0. Dedicated Users Table (Multi-tenant browser login, OTP & password)
CREATE TABLE IF NOT EXISTS public.users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    name VARCHAR(100) DEFAULT '',
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 0.1 OTP Codes Table (Email OTP login, signup & password reset)
CREATE TABLE IF NOT EXISTS public.otp_codes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) NOT NULL,
    otp_code VARCHAR(10) NOT NULL,
    purpose VARCHAR(50) NOT NULL, -- 'login', 'signup', 'forgot_password'
    expires_at TIMESTAMPTZ NOT NULL,
    used BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_otp_email_purpose ON public.otp_codes(email, purpose, used);

-- 1. Profiles Table (supports multiple profiles & user accounts)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL DEFAULT 'Default User',
    avatar_url TEXT DEFAULT '',
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ensure profiles.user_id references public.users(id) rather than auth.users(id)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_constraint c
        JOIN pg_class t ON c.confrelid = t.oid
        JOIN pg_namespace n ON t.relnamespace = n.oid
        WHERE c.conname = 'profiles_user_id_fkey' 
        AND n.nspname = 'auth' AND t.relname = 'users'
    ) THEN
        ALTER TABLE public.profiles DROP CONSTRAINT profiles_user_id_fkey;
        ALTER TABLE public.profiles ADD CONSTRAINT profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
    END IF;
END $$;

-- 2. Browser History Table
CREATE TABLE IF NOT EXISTS public.browser_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    profile_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    title TEXT DEFAULT 'Untitled',
    favicon_url TEXT DEFAULT '',
    visit_count INT DEFAULT 1,
    visited_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Bookmarks Table
CREATE TABLE IF NOT EXISTS public.bookmarks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    profile_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    url TEXT NOT NULL,
    favicon_url TEXT DEFAULT '',
    folder VARCHAR(100) DEFAULT 'Bookmarks Bar',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Browser Settings Table
CREATE TABLE IF NOT EXISTS public.browser_settings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    profile_id UUID UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
    search_engine VARCHAR(50) DEFAULT 'google',
    home_page_url TEXT DEFAULT 'about:blank',
    startup_behavior VARCHAR(50) DEFAULT 'newtab', -- 'newtab' or 'restore'
    theme VARCHAR(50) DEFAULT 'dark',              -- 'dark', 'light', 'glass', 'cyber'
    bookmarks_bar_visible BOOLEAN DEFAULT true,
    do_not_track BOOLEAN DEFAULT true,
    clear_cache_on_exit BOOLEAN DEFAULT false,
    ai_sidepanel_enabled BOOLEAN DEFAULT true,
    gemini_api_key TEXT DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Dynamic Shortcuts Table
CREATE TABLE IF NOT EXISTS public.shortcuts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    profile_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    title VARCHAR(100) NOT NULL,
    url TEXT NOT NULL,
    color VARCHAR(30) DEFAULT '#6366f1',
    icon_letter VARCHAR(10) DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for lightning fast searching and filtering
CREATE INDEX IF NOT EXISTS idx_history_profile_time ON public.browser_history(profile_id, visited_at DESC);
CREATE INDEX IF NOT EXISTS idx_history_url ON public.browser_history(url);
CREATE INDEX IF NOT EXISTS idx_bookmarks_profile ON public.bookmarks(profile_id);
CREATE INDEX IF NOT EXISTS idx_shortcuts_profile ON public.shortcuts(profile_id);

-- 6. AI Co-Pilot Persistent Chat Threads & Messages
CREATE TABLE IF NOT EXISTS public.copilot_chats (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL DEFAULT 'New Chat',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.copilot_messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    chat_id UUID NOT NULL REFERENCES public.copilot_chats(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL CHECK (role IN ('user', 'assistant')),
    status VARCHAR(30) DEFAULT 'done',
    content TEXT NOT NULL DEFAULT '',
    pause_reason VARCHAR(50),
    steps JSONB DEFAULT '[]'::jsonb,
    scraped JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_copilot_chats_user_updated ON public.copilot_chats(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_copilot_messages_chat_created ON public.copilot_messages(chat_id, created_at ASC);

-- Row Level Security (RLS) setup
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.browser_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.browser_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shortcuts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.copilot_chats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.copilot_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all on users" ON public.users;
CREATE POLICY "Allow all on users" ON public.users FOR ALL USING (true);

DROP POLICY IF EXISTS "Allow all on otp_codes" ON public.otp_codes;
CREATE POLICY "Allow all on otp_codes" ON public.otp_codes FOR ALL USING (true);

DROP POLICY IF EXISTS "Allow select on profiles" ON public.profiles;
CREATE POLICY "Allow select on profiles" ON public.profiles FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow insert on profiles" ON public.profiles;
CREATE POLICY "Allow insert on profiles" ON public.profiles FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow update on profiles" ON public.profiles;
CREATE POLICY "Allow update on profiles" ON public.profiles FOR UPDATE USING (true);

DROP POLICY IF EXISTS "Allow delete on profiles" ON public.profiles;
CREATE POLICY "Allow delete on profiles" ON public.profiles FOR DELETE USING (true);

DROP POLICY IF EXISTS "Allow all on browser_history" ON public.browser_history;
CREATE POLICY "Allow all on browser_history" ON public.browser_history FOR ALL USING (true);

DROP POLICY IF EXISTS "Allow all on bookmarks" ON public.bookmarks;
CREATE POLICY "Allow all on bookmarks" ON public.bookmarks FOR ALL USING (true);

DROP POLICY IF EXISTS "Allow all on browser_settings" ON public.browser_settings;
CREATE POLICY "Allow all on browser_settings" ON public.browser_settings FOR ALL USING (true);

DROP POLICY IF EXISTS "Allow all on shortcuts" ON public.shortcuts;
CREATE POLICY "Allow all on shortcuts" ON public.shortcuts FOR ALL USING (true);

DROP POLICY IF EXISTS "Allow all on copilot_chats" ON public.copilot_chats;
CREATE POLICY "Allow all on copilot_chats" ON public.copilot_chats FOR ALL USING (true);

DROP POLICY IF EXISTS "Allow all on copilot_messages" ON public.copilot_messages;
CREATE POLICY "Allow all on copilot_messages" ON public.copilot_messages FOR ALL USING (true);

-- Insert a default profile and settings for instant out-of-the-box usage
INSERT INTO public.profiles (id, name, avatar_url, is_active)
VALUES ('00000000-0000-0000-0000-000000000001', 'Primary Profile', '', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.browser_settings (profile_id, search_engine, theme)
VALUES ('00000000-0000-0000-0000-000000000001', 'google', 'dark')
ON CONFLICT (profile_id) DO NOTHING;

-- Note: No default bookmarks or shortcuts seeded.
-- Users start with a clean slate. Add your own bookmarks and shortcuts from the browser UI.

