import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { gameService } from '../services/gameService';
import { Users, UserPlus } from 'lucide-react';

export default function Home() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleCreate = async () => {
    if (!name.trim()) return setError('Please enter your name');
    setLoading(true);
    setError('');
    try {
      const { code: newCode } = await gameService.createRoom(name);
      await gameService.notifyUpdate(newCode);
      navigate(`/room/${newCode}`);
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('An unknown error occurred');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async () => {
    if (!name.trim()) return setError('Please enter your name');
    if (!code.trim()) return setError('Please enter a room code');
    setLoading(true);
    setError('');
    try {
      await gameService.joinRoom(code, name);
      await gameService.notifyUpdate(code);
      navigate(`/room/${code.toUpperCase()}`);
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message || 'Room not found');
      } else {
        setError('Room not found');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center p-6 bg-slate-800 rounded-xl shadow-xl w-full">
      <h1 className="text-4xl font-bold mb-8 text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-emerald-400">
        Impostor
      </h1>
      
      {error && <div className="mb-4 text-red-400 text-sm bg-red-900/20 p-3 rounded w-full text-center border border-red-900/50">{error}</div>}

      <div className="w-full space-y-4">
        <div>
          <label className="block text-sm text-slate-400 mb-1">Your Name</label>
          <input 
            type="text" 
            value={name} 
            onChange={e => setName(e.target.value)} 
            placeholder="e.g. Detective"
            className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-blue-500 outline-none"
            maxLength={20}
          />
        </div>

        <div className="pt-4 border-t border-slate-700">
          <button 
            onClick={handleCreate} 
            disabled={loading}
            className="w-full bg-blue-600 hover:bg-blue-500 text-white font-semibold py-3 px-4 rounded-lg flex items-center justify-center gap-2 transition disabled:opacity-50"
          >
            <UserPlus size={20} />
            Create New Game
          </button>
        </div>

        <div className="relative py-4">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-slate-700"></div>
          </div>
          <div className="relative flex justify-center">
            <span className="bg-slate-800 px-3 text-sm text-slate-500">OR</span>
          </div>
        </div>

        <div className="flex gap-2">
          <input 
            type="text" 
            value={code} 
            onChange={e => setCode(e.target.value.toUpperCase())} 
            placeholder="ROOM CODE"
            className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-white uppercase tracking-widest focus:ring-2 focus:ring-emerald-500 outline-none"
            maxLength={6}
          />
          <button 
            onClick={handleJoin} 
            disabled={loading}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-6 rounded-lg flex items-center justify-center gap-2 transition disabled:opacity-50 min-w-24"
          >
            <Users size={20} />
            Join
          </button>
        </div>
      </div>
    </div>
  );
}
