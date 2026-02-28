-- Enable pgcrypto for UUIDs and random
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Word list table
CREATE TABLE IF NOT EXISTS word_list (
  id SERIAL PRIMARY KEY,
  word TEXT NOT NULL
);

-- Ensure uniqueness for idempotency on re-runs
ALTER TABLE word_list DROP CONSTRAINT IF EXISTS word_list_word_key;
ALTER TABLE word_list ADD CONSTRAINT word_list_word_key UNIQUE (word);

ALTER TABLE word_list ENABLE ROW LEVEL SECURITY;

-- Insert some seed words
INSERT INTO word_list (word) VALUES 
  ('Hospital'), ('School'), ('Beach'), ('Bank'), ('Casino'),
  ('Police Station'), ('Restaurant'), ('Airplane'), ('Submarine'),
  ('Space Station'), ('Movie Theater'), ('Supermarket'), ('Zoo'),
  ('Amusement Park'), ('Library'), ('Museum')
ON CONFLICT (word) DO NOTHING;

-- Rooms table
CREATE TABLE IF NOT EXISTS rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  word TEXT NOT NULL,
  status TEXT DEFAULT 'lobby',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Players table
CREATE TABLE IF NOT EXISTS players (
  id UUID PRIMARY KEY,
  room_id UUID REFERENCES rooms(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT DEFAULT 'player',
  is_host BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE players ENABLE ROW LEVEL SECURITY;

-- Players can only access their own rows
CREATE POLICY "Users can insert themselves" ON players
FOR INSERT TO anon, authenticated
WITH CHECK (id = auth.uid());

CREATE POLICY "Users can select themselves" ON players
FOR SELECT TO anon, authenticated
USING (id = auth.uid());

CREATE POLICY "Users can update themselves" ON players
FOR UPDATE TO anon, authenticated
USING (id = auth.uid());

CREATE POLICY "Users can delete themselves" ON players
FOR DELETE TO anon, authenticated
USING (id = auth.uid());

-- NO policies on rooms: external access is strictly via RPC

DROP VIEW IF EXISTS public_players;

-- Get lobby players securely via RPC instead of a view
CREATE OR REPLACE FUNCTION get_lobby_players(target_room_id UUID)
RETURNS TABLE (id UUID, room_id UUID, name TEXT, is_host BOOLEAN, created_at TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY SELECT p.id, p.room_id, p.name, p.is_host, p.created_at 
  FROM players p 
  WHERE p.room_id = target_room_id;
END;
$$;

-- RPC functions (SECURITY DEFINER allows them to bypass RLS)

-- Get room by code securely
CREATE OR REPLACE FUNCTION get_room_by_code(room_code TEXT)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  room_record RECORD;
BEGIN
  SELECT id, code, status, created_at INTO room_record
  FROM rooms WHERE code = upper(room_code);
  
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Room not found';
  END IF;
  
  RETURN json_build_object(
    'id', room_record.id,
    'code', room_record.code,
    'status', room_record.status,
    'created_at', room_record.created_at
  );
END;
$$;

-- Create room
CREATE OR REPLACE FUNCTION create_room(player_name TEXT) 
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_room_id UUID;
  new_room_code TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Generate short random code
  new_room_code := upper(substring(md5(random()::text) from 1 for 6));
  
  INSERT INTO rooms (code, word, status)
  VALUES (new_room_code, 'TBD', 'lobby')
  RETURNING id INTO new_room_id;
  
  INSERT INTO players (id, room_id, name, is_host)
  VALUES (auth.uid(), new_room_id, player_name, true);
  
  RETURN json_build_object('room_id', new_room_id, 'code', new_room_code);
END;
$$;

-- Join room
CREATE OR REPLACE FUNCTION join_room(room_code TEXT, player_name TEXT)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_room_id UUID;
  room_status TEXT;
  existing_count INT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT id, status INTO target_room_id, room_status
  FROM rooms WHERE code = upper(room_code);
  
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Room not found';
  END IF;
  
  IF room_status != 'lobby' THEN
    -- Check if player is already in this room before rejecting
    SELECT count(*) INTO existing_count FROM players WHERE id = auth.uid() AND room_id = target_room_id;
    IF existing_count = 0 THEN
      RAISE EXCEPTION 'Cannot join room in progress';
    END IF;
  END IF;
  
  INSERT INTO players (id, room_id, name, is_host)
  VALUES (auth.uid(), target_room_id, player_name, false)
  ON CONFLICT (id) DO UPDATE SET room_id = EXCLUDED.room_id, name = EXCLUDED.name;
  
  RETURN json_build_object('room_id', target_room_id);
END;
$$;

-- Start Game
CREATE OR REPLACE FUNCTION start_game(target_room_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller_is_host BOOLEAN;
  random_word TEXT;
  impostor_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT is_host INTO caller_is_host FROM players WHERE id = auth.uid() AND room_id = target_room_id;
  
  IF caller_is_host IS NULL OR NOT caller_is_host THEN
    RAISE EXCEPTION 'Only host can start the game';
  END IF;
  
  -- Pick random word
  SELECT word INTO random_word FROM word_list ORDER BY random() LIMIT 1;
  IF random_word IS NULL THEN
    random_word := 'Secret Base';
  END IF;
  
  -- Pick impostor
  SELECT id INTO impostor_id FROM players WHERE room_id = target_room_id ORDER BY random() LIMIT 1;
  IF impostor_id IS NULL THEN
    RAISE EXCEPTION 'No players in room';
  END IF;
  
  -- Update roles
  UPDATE players SET role = 'impostor' WHERE id = impostor_id;
  UPDATE players SET role = 'player' WHERE room_id = target_room_id AND id != impostor_id;
  
  -- Update room status and word
  UPDATE rooms SET word = random_word, status = 'playing' WHERE id = target_room_id;
END;
$$;

-- Get My State securely
CREATE OR REPLACE FUNCTION get_my_state(target_room_id UUID)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  my_role TEXT;
  room_status TEXT;
  secret_word TEXT;
  returned_word TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT status, word INTO room_status, secret_word
  FROM rooms WHERE id = target_room_id;
  
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Room not found';
  END IF;
  
  SELECT role INTO my_role
  FROM players WHERE id = auth.uid() AND room_id = target_room_id;
  
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Player not in room';
  END IF;
  
  IF my_role = 'player' THEN
    returned_word := secret_word;
  ELSE
    returned_word := NULL;
  END IF;
  
  RETURN json_build_object(
    'status', room_status,
    'role', my_role,
    'word', returned_word
  );
END;
$$;

-- Cleanup Cron Job (requires pg_cron)
CREATE EXTENSION IF NOT EXISTS pg_cron;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cleanup-old-rooms') THEN
    PERFORM cron.schedule('cleanup-old-rooms', '0 * * * *', 'DELETE FROM rooms WHERE created_at < NOW() - INTERVAL ''24 hours''');
  END IF;
END $$;
