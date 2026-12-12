-- ============================================================================
-- JAMMING — Supabase PostgreSQL Schema & Row Level Security (RLS)
-- Sesuai docs/PRD.md Section 5.4 & Section 7 (Server-Authoritative State)
-- ============================================================================

-- Enable pgcrypto for gen_random_uuid() if not already enabled
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. rooms
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code TEXT NOT NULL UNIQUE,
  created_by UUID NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours')
);

CREATE INDEX IF NOT EXISTS idx_rooms_room_code ON public.rooms (room_code);
CREATE INDEX IF NOT EXISTS idx_rooms_status_expires ON public.rooms (status, expires_at);

-- ----------------------------------------------------------------------------
-- 2. room_members
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.room_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  display_name TEXT NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 1 AND 32),
  is_online BOOLEAN NOT NULL DEFAULT TRUE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (room_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_room_members_room_id ON public.room_members (room_id);

-- ----------------------------------------------------------------------------
-- 3. queue_items
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.queue_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  video_id TEXT NOT NULL,
  title TEXT NOT NULL,
  channel_name TEXT NOT NULL DEFAULT '',
  thumbnail_url TEXT NOT NULL DEFAULT '',
  duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  added_by UUID NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_queue_items_room_position ON public.queue_items (room_id, position);

-- ----------------------------------------------------------------------------
-- 4. playback_states
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.playback_states (
  room_id UUID PRIMARY KEY REFERENCES public.rooms(id) ON DELETE CASCADE,
  current_video_id TEXT,
  current_queue_item_id UUID REFERENCES public.queue_items(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'stopped' CHECK (status IN ('playing', 'paused', 'ended', 'stopped')),
  position_seconds NUMERIC NOT NULL DEFAULT 0 CHECK (position_seconds >= 0),
  scheduled_start_at TIMESTAMPTZ,
  server_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0)
);

-- ----------------------------------------------------------------------------
-- 5. room_settings
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.room_settings (
  room_id UUID PRIMARY KEY REFERENCES public.rooms(id) ON DELETE CASCADE,
  loop_mode TEXT NOT NULL DEFAULT 'off' CHECK (loop_mode IN ('off', 'all', 'one')),
  shuffle_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  shuffle_seed TEXT,
  auto_recommendation_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  queue_revision INTEGER NOT NULL DEFAULT 0 CHECK (queue_revision >= 0)
);

-- ----------------------------------------------------------------------------
-- 6. playback_history
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.playback_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  video_id TEXT NOT NULL,
  played_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source TEXT NOT NULL DEFAULT 'queue' CHECK (source IN ('queue', 'recommendation'))
);

CREATE INDEX IF NOT EXISTS idx_playback_history_room_played ON public.playback_history (room_id, played_at DESC);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- Architecture: Server-Authoritative State.
-- - Client (anon/authenticated) may only READ state if needed;
-- - ALL mutations (INSERT/UPDATE/DELETE) MUST go through Next.js API routes
--   using the Supabase service_role key (which bypasses RLS).
-- ============================================================================

ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.queue_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.playback_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.playback_history ENABLE ROW LEVEL SECURITY;

-- Read-only policies for anon/authenticated clients
DROP POLICY IF EXISTS "Allow read active rooms" ON public.rooms;
CREATE POLICY "Allow read active rooms"
  ON public.rooms FOR SELECT
  TO anon, authenticated
  USING (status = 'active');

DROP POLICY IF EXISTS "Allow read room members" ON public.room_members;
CREATE POLICY "Allow read room members"
  ON public.room_members FOR SELECT
  TO anon, authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "Allow read queue items" ON public.queue_items;
CREATE POLICY "Allow read queue items"
  ON public.queue_items FOR SELECT
  TO anon, authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "Allow read playback states" ON public.playback_states;
CREATE POLICY "Allow read playback states"
  ON public.playback_states FOR SELECT
  TO anon, authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "Allow read room settings" ON public.room_settings;
CREATE POLICY "Allow read room settings"
  ON public.room_settings FOR SELECT
  TO anon, authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "Allow read playback history" ON public.playback_history;
CREATE POLICY "Allow read playback history"
  ON public.playback_history FOR SELECT
  TO anon, authenticated
  USING (TRUE);

-- Note: No INSERT, UPDATE, or DELETE policies are granted to anon/authenticated.
-- All writes are strictly validated and executed server-side via service_role.

-- ============================================================================
-- TABLE PRIVILEGES (Required for Supabase API roles)
-- ============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;

