import { motion } from 'framer-motion';

/**
 * Splash de marque pendant la connexion au flux temps réel. Pas de spinner
 * générique : le monogramme « soleil levant » se trace, une barre progresse,
 * puis fondu de sortie dès le premier snapshot reçu.
 */
export function Preloader() {
  const draw = {
    hidden: { pathLength: 0, opacity: 0 },
    show: (i: number) => ({
      pathLength: 1,
      opacity: 1,
      transition: { pathLength: { duration: 0.7, ease: [0.23, 1, 0.32, 1], delay: i * 0.12 }, opacity: { duration: 0.2, delay: i * 0.12 } },
    }),
  };

  return (
    <motion.div
      className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-bg"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.45, ease: [0.23, 1, 0.32, 1] }}
    >
      <motion.svg width="64" height="64" viewBox="0 0 26 26" fill="none" className="text-warning">
        <motion.circle cx="13" cy="14.5" r="6.5" stroke="currentColor" strokeWidth="1.2" variants={draw} initial="hidden" animate="show" custom={1} />
        <motion.path d="M3 21h20" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" variants={draw} initial="hidden" animate="show" custom={0} />
        <motion.path d="M13 2v3" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" variants={draw} initial="hidden" animate="show" custom={2} />
        <motion.path d="M5 6l1.6 1.6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" variants={draw} initial="hidden" animate="show" custom={2.4} />
        <motion.path d="M21 6l-1.6 1.6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" variants={draw} initial="hidden" animate="show" custom={2.8} />
      </motion.svg>

      <motion.div
        className="mt-5 text-center"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.23, 1, 0.32, 1], delay: 0.3 }}
      >
        <div className="text-lg font-semibold tracking-tight text-white">Hyperion</div>
        <div className="text-xs text-muted">supervision temps réel</div>
      </motion.div>

      <div className="mt-6 h-px w-40 overflow-hidden bg-line">
        <motion.div
          className="h-full w-full origin-left bg-warning"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 0.92 }}
          transition={{ duration: 1.6, ease: [0.23, 1, 0.32, 1] }}
        />
      </div>
      <div className="mt-3 text-[11px] uppercase tracking-[0.14em] text-muted">connexion au flux</div>
    </motion.div>
  );
}
