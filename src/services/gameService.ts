import { supabase } from '../lib/supabase';

export interface RoomState {
  status: 'lobby' | 'playing' | 'finished';
  role: 'player' | 'impostor';
  word: string | null;
}

export interface Player {
  id: string;
  room_id: string;
  name: string;
  is_host: boolean;
  created_at: string;
}

export const gameService = {
  signInAnonymously: async () => {
    const { data: { user }, error } = await supabase.auth.signInAnonymously();
    if (error) throw error;
    return user;
  },

  getRoomByCode: async (roomCode: string) => {
    const { data, error } = await supabase.rpc('get_room_by_code', { room_code: roomCode });
    if (error) throw error;
    return data as { id: string; code: string; status: string };
  },

  createRoom: async (playerName: string) => {
    const { data, error } = await supabase.rpc('create_room', { player_name: playerName });
    if (error) throw error;
    return data as { room_id: string; code: string };
  },

  joinRoom: async (roomCode: string, playerName: string) => {
    const { data, error } = await supabase.rpc('join_room', { room_code: roomCode, player_name: playerName });
    if (error) throw error;
    return data as { room_id: string };
  },

  startGame: async (roomId: string) => {
    const { error } = await supabase.rpc('start_game', { target_room_id: roomId });
    if (error) throw error;
  },

  getMyState: async (roomId: string) => {
    const { data, error } = await supabase.rpc('get_my_state', { target_room_id: roomId });
    if (error) throw error;
    return data as RoomState;
  },

  getPlayers: async (roomId: string) => {
    const { data, error } = await supabase
      .rpc('get_lobby_players', { target_room_id: roomId });
    if (error) throw error;

    // Sort by created_at since RPC doesn't guarantee order inherently without an ORDER BY clause
    const sorted = [...(data as Player[])].sort((a, b) =>
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
    return sorted;
  },

  notifyUpdate: async (roomCode: string) => {
    // Send a broadcast message to tell all clients to refetch data
    const channel = supabase.channel(`room:${roomCode}`);
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        channel.send({
          type: 'broadcast',
          event: 'state_changed',
          payload: {},
        }).then(() => {
          supabase.removeChannel(channel);
        });
      }
    });
  }
};
