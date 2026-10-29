-- ========================================================
-- Supabase PostgreSQL Schema for AI-Browser (PERN Architecture)
-- ========================================================

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Profiles Table (supports multiple profiles & user accounts)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL DEFAULT 'Default User',
    avatar_url TEXT DEFAULT '',
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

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

-- Row Level Security (RLS) setup
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.browser_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.browser_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shortcuts ENABLE ROW LEVEL SECURITY;

-- Allow public access for local desktop client or anon key (can be tightened with auth.uid() in production)
CREATE POLICY "Allow select on profiles" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "Allow insert on profiles" ON public.profiles FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow update on profiles" ON public.profiles FOR UPDATE USING (true);
CREATE POLICY "Allow delete on profiles" ON public.profiles FOR DELETE USING (true);

CREATE POLICY "Allow all on browser_history" ON public.browser_history FOR ALL USING (true);
CREATE POLICY "Allow all on bookmarks" ON public.bookmarks FOR ALL USING (true);
CREATE POLICY "Allow all on browser_settings" ON public.browser_settings FOR ALL USING (true);
CREATE POLICY "Allow all on shortcuts" ON public.shortcuts FOR ALL USING (true);

-- Insert a default profile and settings for instant out-of-the-box usage
INSERT INTO public.profiles (id, name, avatar_url, is_active)
VALUES ('00000000-0000-0000-0000-000000000001', 'Primary Profile', '', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.browser_settings (profile_id, search_engine, theme)
VALUES ('00000000-0000-0000-0000-000000000001', 'google', 'dark')
ON CONFLICT (profile_id) DO NOTHING;

-- Default sample bookmarks
INSERT INTO public.bookmarks (profile_id, title, url, favicon_url)
VALUES 
('00000000-0000-0000-0000-000000000001', 'Google', 'https://www.google.com', 'https://www.google.com/favicon.ico'),
('00000000-0000-0000-0000-000000000001', 'GitHub', 'https://github.com', 'https://github.githubassets.com/favicons/favicon.svg'),
('00000000-0000-0000-0000-000000000001', 'Wikipedia', 'https://www.wikipedia.org', 'https://en.wikipedia.org/static/favicon/wikipedia.ico'),
('00000000-0000-0000-0000-000000000001', 'YouTube', 'https://www.youtube.com', 'https://www.youtube.com/favicon.ico')
ON CONFLICT DO NOTHING;

-- Default sample shortcuts
INSERT INTO public.shortcuts (profile_id, title, url, color, icon_letter)
VALUES
('00000000-0000-0000-0000-000000000001', 'Google', 'https://www.google.com', '#4285F4', 'G'),
('00000000-0000-0000-0000-000000000001', 'GitHub', 'https://github.com', '#24292e', 'GH'),
('00000000-0000-0000-0000-000000000001', 'YouTube', 'https://www.youtube.com', '#FF0000', 'YT'),
('00000000-0000-0000-0000-000000000001', 'Supabase', 'https://supabase.com', '#3ECF8E', 'SB'),
('00000000-0000-0000-0000-000000000001', 'Wikipedia', 'https://www.wikipedia.org', '#555555', 'W'),
('00000000-0000-0000-0000-000000000001', 'ChatGPT', 'https://chatgpt.com', '#10a37f', 'AI'),
('00000000-0000-0000-0000-000000000001', 'Reddit', 'https://reddit.com', '#FF4500', 'R'),
('00000000-0000-0000-0000-000000000001', 'arXiv Papers', 'https://arxiv.org', '#B31B1B', 'AX')
ON CONFLICT DO NOTHING;

