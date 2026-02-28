import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { gameService, type Player, type RoomState } from '../services/gameService';
import { supabase } from '../lib/supabase';
import { Users, Play, Crown, AlertTriangle, Eye, EyeOff } from 'lucide-react';

export default function Room() {
  const { code } = useParams();
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [showWord, setShowWord] = useState(false);
  const [starting, setStarting] = useState(false);
  const [roomId, setRoomId] = useState<string | null>(null);
  
  const me = players.find(p => p.id === userId);

  const fetchState = useCallback(async (currentRoomId: string) => {
    try {
      const state = await gameService.getMyState(currentRoomId);
      setRoomState(state);
      const dbPlayers = await gameService.getPlayers(currentRoomId);
      setPlayers(dbPlayers);
    } catch (err) {
      if (err instanceof Error) {
        if (err.message.includes('not in room') || err.message.includes('not found')) {
          navigate('/');
        } else {
          setError(err.message);
        }
      } else {
          setError('An unknown error occurred');
      }
    }
  }, [navigate]);

  useEffect(() => {
    let mounted = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const init = async () => {
      if (!code) return navigate('/');
      try {
        const { data: { session } } = await supabase.auth.getSession();
        setUserId(session?.user?.id || null);

        const room = await gameService.getRoomByCode(code);
        setRoomId(room.id);
        
        await fetchState(room.id);
        
        if (mounted) setLoading(false);
        
        // Supabase Broadcast Subscription
        channel = supabase.channel(`room:${code}`);
        channel.on('broadcast', { event: 'state_changed' }, () => {
          fetchState(room.id);
        });
        channel.subscribe();
      } catch {
        navigate('/');
      }
    };
    
    init();

    return () => {
      mounted = false;
      if (channel) supabase.removeChannel(channel);
    };
  }, [code, navigate, fetchState]);

  const handleStart = async () => {
    if (!roomId) return;
    setStarting(true);
    try {
      await gameService.startGame(roomId);
      await gameService.notifyUpdate(code!);
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('An unknown error occurred');
      }
    } finally {
      setStarting(false);
    }
  };

  if (loading) {
    return <div className="text-slate-400 flex items-center justify-center p-8">Loading room...</div>;
  }

  if (roomState?.status === 'playing') {
    return (
      <div className="flex flex-col items-center justify-center p-6 bg-slate-800 rounded-xl shadow-xl w-full text-center slide-in-bottom">
        <h2 className="text-2xl font-bold mb-8 text-slate-300">Your Role</h2>
        
        {roomState.role === 'impostor' ? (
          <div className="bg-red-900/40 border border-red-700/50 p-8 rounded-2xl w-full mb-8 flex flex-col items-center">
            <AlertTriangle size={48} className="text-red-500 mb-4" />
            <div className="text-3xl font-black text-red-500 uppercase tracking-widest mb-2">Impostor</div>
            <p className="text-red-300 text-sm">Blend in. Don't let them know.</p>
          </div>
        ) : (
          <div className="bg-blue-900/30 border border-blue-700/50 p-8 rounded-2xl w-full mb-8 flex flex-col items-center">
            <Crown size={32} className="text-blue-400 mb-4" />
            <div className="text-lg text-blue-300 uppercase tracking-widest mb-4">Player</div>
            
            <button 
              onPointerDown={() => setShowWord(true)}
              onPointerUp={() => setShowWord(false)}
              onPointerLeave={() => setShowWord(false)}
              onContextMenu={e => e.preventDefault()}
              className="mt-2 w-full max-w-[240px] bg-slate-900 border border-slate-700 p-6 rounded-xl relative overflow-hidden select-none active:scale-95 transition-transform cursor-pointer flex flex-col items-center gap-2 shadow-inner"
            >
              {showWord ? (
                <>
                  <Eye size={24} className="text-emerald-400 animate-pulse" />
                  <span className="text-3xl font-bold text-emerald-400 tracking-wide">{roomState.word}</span>
                </>
              ) : (
                <>
                  <EyeOff size={24} className="text-slate-500" />
                  <span className="text-slate-400 font-medium">Hold to reveal</span>
                </>
              )}
            </button>
            <p className="text-slate-500 text-xs mt-6">Keep this secret.</p>
          </div>
        )}

        <div className="text-slate-400 text-sm mt-4">
          Wait for the host to reset the game, or talk it out!
        </div>
      </div>
    );
  }

  // Lobby
  return (
    <div className="flex flex-col items-center p-6 bg-slate-800 rounded-xl shadow-xl w-full fade-in">
      <div className="w-full flex justify-between items-center border-b border-slate-700 pb-4 mb-6">
        <div>
          <span className="text-xs text-slate-400 uppercase tracking-wider block">Room Code</span>
          <span className="text-2xl font-bold text-white tracking-widest">{code}</span>
        </div>
        <div className="flex items-center gap-2 bg-slate-900 px-3 py-1.5 rounded-full text-sm font-medium text-blue-400 border border-slate-700 shadow-inner">
          <Users size={16} />
          <span>{players.length}</span>
        </div>
      </div>
      
      {error && <div className="mb-4 text-red-400 text-sm bg-red-900/20 p-3 rounded w-full text-center border border-red-900/50">{error}</div>}

      <div className="w-full space-y-2 mb-8 max-h-[50vh] overflow-y-auto pr-2 custom-scrollbar">
        {players.map(p => {
          const isMe = p.id === userId;
          return (
            <div key={p.id} className={`flex items-center justify-between p-3 rounded-lg border transition-colors ${isMe ? 'bg-blue-900/20 border-blue-800/50' : 'bg-slate-900/50 border-slate-700'}`}>
              <div className="flex items-center gap-3">
                <span className={`font-medium ${isMe ? 'text-blue-300' : 'text-slate-200'}`}>
                  {p.name} {isMe && '(You)'}
                </span>
              </div>
              {p.is_host && <Crown size={18} className="text-amber-400" />}
            </div>
          );
        })}
      </div>

      {me?.is_host ? (
        <button 
          onClick={handleStart} 
          disabled={starting || players.length < 3}
          className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-4 px-4 rounded-xl flex items-center justify-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed shadow-lg active:scale-[0.98]"
        >
          <Play fill="currentColor" size={20} />
          {players.length < 3 ? 'Waiting for players (min 3)' : 'Start Game'}
        </button>
      ) : (
        <div className="w-full bg-slate-900 text-slate-400 text-center py-4 rounded-xl border border-slate-700 shadow-inner">
          Waiting for host to start...
        </div>
      )}
    </div>
  );
}
