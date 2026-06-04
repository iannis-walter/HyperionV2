const REPO = 'https://github.com/iannis-walter/HyperionV2';

/** Pied de page : provenance du projet + accès aux docs (point « à propos »). */
export function Footer() {
  return (
    <footer className="mt-10 flex flex-col items-center gap-2 border-t border-line pt-5 text-xs text-muted sm:flex-row sm:justify-between">
      <p>
        <span className="text-white/80">Hyperion</span> · supervision temps réel · démo avec données simulées
      </p>
      <nav className="flex items-center gap-4">
        <a href={REPO} target="_blank" rel="noreferrer" className="hover:text-white">
          Code source ↗
        </a>
        <a href={`${REPO}/blob/main/docs/ARCHITECTURE.md`} target="_blank" rel="noreferrer" className="hover:text-white">
          Architecture ↗
        </a>
        <a href={`${REPO}/blob/main/docs/DEMO_STORYBOARD.md`} target="_blank" rel="noreferrer" className="hover:text-white">
          Storyboard ↗
        </a>
      </nav>
    </footer>
  );
}
