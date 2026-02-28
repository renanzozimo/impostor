# 🎭 Impostor Party Game — Vision Document

---

# 1. Product Vision

A lightweight, web-based social deduction party game inspired by games like Spyfall and Impostor.

The game must be:
- Mobile-first
- Extremely fast to join (<30 seconds)
- No login required
- Safe against cheating via database inspection
- Fully playable with only role distribution (discussion happens offline)

Core Flow:
Room Creation → Lobby → Role Assignment → Game Loop → Reset

---

# 2. Tech Stack

Frontend:
- React
- Tailwind CSS
- Mobile-first UI
- Hosted on Vercel

Backend:
- Supabase (Postgres + Realtime)
- Supabase Row Level Security (RLS)
- Supabase Edge Functions (if needed)

No custom server.

---

# 3. Core Game Flow

## 3.1 Room Creation

When a user clicks "Create Game":

System must:
- Generate short readable room code (6 chars)
- Create room record
- Set status = 'lobby'
- Assign creator as host
- Generate UUID for player and store in localStorage

---

## 3.2 Joining a Room

Players join via:

/room/{code}

If room does not exist:
Display: "Room not found"

Player identity:
- UUID stored in localStorage
- Used as primary key in players table

---

## 3.3 Lobby

Lobby shows:
- Room code
- Realtime list of players
- Host indicator
- Button "Start Game" (host only)

Realtime updates via Supabase Realtime.

---

## 3.4 Start Game

When host clicks "Start":

System must:

1. Randomly choose one impostor
2. Generate a random word from predefined word list
3. Assign roles in database
4. Change room status to 'playing'

IMPORTANT:
This must happen securely.
Preferably via:
- Supabase RPC function
OR
- Supabase Edge Function

Never assign roles purely client-side.

---

## 3.5 Role Reveal Screen

If role = player:
Display secret word.

If role = impostor:
Display:
"You are the impostor."

Role must:
- Be fetched once
- Stored in local state
- Not repeatedly queried

---

## 3.6 Game Reset

Host may:
- Reset room to 'lobby'
OR
- Delete room entirely

---

# 4. Database Schema

## Table: rooms

- id UUID (PK)
- code TEXT UNIQUE NOT NULL
- word TEXT NOT NULL
- status TEXT DEFAULT 'lobby' (lobby | playing | finished)
- created_at TIMESTAMPTZ DEFAULT NOW()

---

## Table: players

- id UUID PRIMARY KEY (from client localStorage)
- room_id UUID REFERENCES rooms(id) ON DELETE CASCADE
- name TEXT NOT NULL
- role TEXT DEFAULT 'player' (player | impostor)
- is_host BOOLEAN DEFAULT FALSE
- created_at TIMESTAMPTZ DEFAULT NOW()

---

# 5. Security Requirements (CRITICAL)

Supabase RLS must enforce:

## 5.1 Room Access

Users may:
- SELECT room status by code

Users may NOT:
- Select all rooms
- Inspect other rooms

---

## 5.2 Player Isolation

A user may:
- INSERT themselves into a room
- UPDATE their own row
- DELETE their own row
- SELECT their own row (including role)

A user may NOT:
- Update other players
- Delete other players
- See other players' roles

When selecting players:
- The role column must not be readable for other rows.

---

## 5.3 Word Protection

The secret word must NOT be readable by:
- Any player before game start
- Any player that is impostor

Recommended:
- Only expose word via RPC when returning player's role
OR
- Restrict access via RLS based on role

---

# 6. Realtime Requirements

Use Supabase Realtime to:

- Update lobby player list instantly
- Detect room status changes
- React to game start
- Handle reconnection after refresh

---

# 7. State Machine

LOBBY:
- Players join
- Host can start

PLAYING:
- Roles assigned
- Word revealed

FINISHED:
- Optional future state

State transitions must be reflected in Realtime.

---

# 8. Session Persistence

Client Identity:
- Generate UUID once
- Store in localStorage
- Reuse on refresh

On refresh:
- Re-subscribe to room channel
- If room not found → redirect to home

---

# 9. Error Handling

Invalid room:
→ Show "Room not found"

Duplicate host:
→ Ensure only first player in room becomes host
Use:
- DB trigger
OR
- Safe conditional insert

Race conditions must be handled server-side.

---

# 10. Cleanup Strategy

Rooms older than 24h should be deleted.

Implementation options:
- Supabase Edge Function (cron)
OR
- Scheduled database job

---

# 11. UI/UX Requirements

- Touch targets ≥ 44x44px
- Minimalist interface
- Large typography for word reveal
- Clear host indicator
- Instant feedback on player count

No heavy assets.

Load time under 2 seconds.

---

# 12. Anti-Cheating Validation

After implementation:

Running:

supabase.from('players').select('*')

Must NOT expose other players' roles.

If it does:
Implementation is invalid.

---

# 13. MVP Success Criteria

MVP is complete if:

- 4 players can create and join a room
- Lobby updates in realtime
- Host starts game
- One player sees impostor message
- Others see identical word
- No one can inspect database to reveal word
- Entire flow < 30 seconds

---

# 14. Database Security Specification (Authoritative)

This section overrides any insecure default Supabase configuration.

Antigravity must generate proper SQL migrations and RLS policies based on the rules below.

---

## 14.1 Authentication Model

- Use Supabase Anonymous Auth.
- Do NOT rely on client-generated UUIDs for identity.
- All player identity must be based on `auth.uid()`.

The frontend must call:

supabase.auth.signInAnonymously()

before interacting with the database.

---

## 14.2 Row Level Security

RLS must be enabled on all tables.

---

### Rooms Table Rules

Users may:
- INSERT rooms
- SELECT room metadata by code

Users may NOT:
- Read rooms arbitrarily
- Access rooms they did not query by code
- Access the secret word directly via normal SELECT

The column `word` must not be readable by clients through direct queries.

Word must only be accessible via controlled RPC or filtered query.

---

### Players Table Rules

Users may:
- INSERT themselves only (id must equal auth.uid())
- SELECT their own row fully (including role)
- UPDATE their own row
- DELETE their own row

Users may NOT:
- SELECT other players' roles
- UPDATE other players
- DELETE other players

---

## 14.3 Lobby Visibility

Lobby requires listing all players in a room.

To support this:

Antigravity must implement one of:

Option A (Preferred):
- A Postgres VIEW that excludes the `role` column
- Clients read from the VIEW, not from the base table

Option B:
- A SELECT policy that hides the role column for non-owners

Under no circumstance may other players' roles be visible.

---

## 14.4 Game Start Security

Role assignment and word generation must:

- Be executed server-side
- Not be computed in frontend
- Not expose all roles in a single query

Implement via:
- Supabase RPC function (SECURITY DEFINER)
OR
- Supabase Edge Function

The frontend must only receive:
- The current player's role
- The word if the role is "player"

---

## 14.5 Anti-Cheating Requirement

After implementation:

Running from browser console:

supabase.from('players').select('*')

Must NOT expose roles of other players.

If it does, the implementation is invalid.

---

## 14.6 No Service Role in Frontend

The service_role key must never be used in frontend code.
Only the public anon key is allowed.

---

## 14.7 Cleanup

Rooms older than 24h must be automatically deleted.

Implement via:
- Scheduled Edge Function
OR
- Postgres scheduled job