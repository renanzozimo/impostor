import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Home from './pages/Home';
import Room from './pages/Room';
import { gameService } from './services/gameService';
import { supabase } from './lib/supabase';

function App() {
  const [init, setInit] = useState(false);

  useEffect(() => {
    const setupAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        await gameService.signInAnonymously();
      }
      setInit(true);
    };
    setupAuth();
  }, []);

  if (!init) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-slate-50">
        Loading...
      </div>
    );
  }

  return (
    <BrowserRouter>
      <main className="min-h-screen bg-slate-900 text-slate-50 flex flex-col items-center p-4">
        <div className="w-full max-w-md mx-auto mt-8 flex flex-col gap-6">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/room/:code" element={<Room />} />
          </Routes>
        </div>
      </main>
    </BrowserRouter>
  );
}

export default App;
