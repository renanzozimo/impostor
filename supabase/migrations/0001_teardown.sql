-- This script completely drops all tables, views, and functions created for the Impostor game

-- Drop Views
DROP VIEW IF EXISTS public_players;

-- Drop Tables (CASCADE handles policies and foreign keys)
DROP TABLE IF EXISTS players CASCADE;
DROP TABLE IF EXISTS rooms CASCADE;
DROP TABLE IF EXISTS word_list CASCADE;

-- Drop RPC Functions
DROP FUNCTION IF EXISTS get_room_by_code(TEXT);
DROP FUNCTION IF EXISTS create_room(TEXT);
DROP FUNCTION IF EXISTS join_room(TEXT, TEXT);
DROP FUNCTION IF EXISTS start_game(UUID);
DROP FUNCTION IF EXISTS get_my_state(UUID);
DROP FUNCTION IF EXISTS get_lobby_players(UUID);

-- Drop Cron Job if exists (requires pg_cron)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_extension WHERE extname = 'pg_cron'
  ) THEN
    PERFORM cron.unschedule('cleanup-old-rooms');
  END IF;
EXCEPTION
    WHEN undefined_table THEN
        -- Do nothing if pg_cron schemas aren't accessible
END $$;
