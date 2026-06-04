import { useEffect, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { connectRealtime, useStore } from './store/useStore.ts';
import { Header } from './components/Header.tsx';
import { HostGrid } from './components/HostGrid.tsx';
import { AlertFeed } from './components/AlertFeed.tsx';
import { TasksPanel } from './components/TasksPanel.tsx';
import { SshPanel } from './components/SshPanel.tsx';
import { HostDetailLayer } from './components/HostDetail.tsx';
import { Toaster } from './components/Toaster.tsx';
import { Footer } from './components/Footer.tsx';
import { Guide } from './components/Guide.tsx';
import { Preloader } from './components/Preloader.tsx';

export default function App() {
  useEffect(() => connectRealtime(), []);
  const ready = useStore((s) => s.order.length > 0);
  const guideOpen = useStore((s) => s.guideOpen);

  // Sécurité : on révèle l'app au bout de 5 s même si le flux n'est pas arrivé.
  const [bootTimedOut, setBootTimedOut] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setBootTimedOut(true), 5000);
    return () => clearTimeout(t);
  }, []);
  const showPreloader = !ready && !bootTimedOut;

  return (
    <>
      <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6">
        <Header />
        <main className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px]">
          <section>
            <HostGrid />
          </section>
          <div className="flex flex-col gap-6">
            <AlertFeed />
            <SshPanel />
            <TasksPanel />
          </div>
        </main>
        <Footer />
        <HostDetailLayer />
        <Toaster />
      </div>

      <AnimatePresence>{guideOpen && <Guide />}</AnimatePresence>
      <AnimatePresence>{showPreloader && <Preloader />}</AnimatePresence>
    </>
  );
}
