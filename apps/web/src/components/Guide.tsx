import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { useStore } from '../store/useStore.ts';
import { RISK } from '../theme/risk.ts';

function Section({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-2 border-t border-line py-8 md:grid-cols-[7rem_1fr] md:gap-8">
      <div className="font-mono text-xs uppercase tracking-[0.14em] text-muted">{n}</div>
      <div>
        <h3 className="text-lg font-semibold tracking-tight text-white">{title}</h3>
        <div className="mt-3 max-w-[65ch] space-y-3 text-sm leading-relaxed text-white/75">{children}</div>
      </div>
    </section>
  );
}

function Swatch({ level, label, desc }: { level: keyof typeof RISK; label: string; desc: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: RISK[level].hex }} />
      <div>
        <span className="font-medium text-white">{label}</span>
        <span className="text-white/60"> · {desc}</span>
      </div>
    </div>
  );
}

export function Guide() {
  const setGuideOpen = useStore((s) => s.setGuideOpen);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setGuideOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setGuideOpen]);

  return (
    <motion.div
      className="fixed inset-0 z-[80] overflow-y-auto bg-bg"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 16 }}
      transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}
    >
      <div className="mx-auto max-w-3xl px-6 py-10">
        <header className="flex items-center justify-between">
          <span className="font-mono text-xs uppercase tracking-[0.14em] text-muted">Guide</span>
          <button
            onClick={() => setGuideOpen(false)}
            className="rounded-lg border border-line px-3 py-1.5 text-sm text-muted transition-colors duration-150 ease-out hover:border-white/20 hover:text-white active:scale-[0.97]"
          >
            Fermer
          </button>
        </header>

        <h1 className="mt-10 max-w-[20ch] text-3xl font-semibold leading-tight tracking-tight text-white">
          Le monitoring qui met en scène l'incident.
        </h1>
        <p className="mt-4 max-w-[60ch] text-base leading-relaxed text-white/70">
          Hyperion supervise un parc de serveurs en temps réel. Son parti pris : la couleur saturée est
          réservée au danger. Tant que tout va bien, l'interface reste calme et presque monochrome. Dès
          qu'un hôte se dégrade, il devient le seul point coloré de l'écran et capte l'œil sans qu'on ait
          à lire la moindre étiquette.
        </p>

        <div className="mt-10">
          <Section n="01" title="Lire le tableau de bord">
            <p>Chaque carte est un hôte. Sa couleur indique son niveau de risque, calculé en continu :</p>
            <div className="mt-2 space-y-2 rounded-xl border border-line bg-panel p-4">
              <Swatch level="healthy" label="Sain" desc="ressources sous contrôle, la carte reste en retrait" />
              <Swatch level="warning" label="Attention" desc="un seuil est approché (75 %), à surveiller" />
              <Swatch level="critical" label="Critique" desc="seuil dépassé (90 %), bordure rouge pulsée" />
            </div>
            <p>
              Les cartes sont triées par sévérité : les hôtes à risque remontent automatiquement en tête.
              Un clic sur une carte ouvre son détail (graphes CPU, mémoire, disque, réseau, température,
              historique et prévision).
            </p>
          </Section>

          <Section n="02" title="Trois sources, une seule vue">
            <p>Les métriques peuvent venir de trois origines, indistinguables une fois affichées :</p>
            <ul className="list-disc space-y-1.5 pl-5 marker:text-muted">
              <li>
                <span className="text-white">Simulateur</span> intégré, pour la démo sans configuration.
              </li>
              <li>
                <span className="text-white">Agent</span> léger installé sur une machine, qui pousse ses
                métriques système réelles.
              </li>
              <li>
                <span className="text-white">SSH agentless</span> : le serveur lit les métriques d'un hôte
                distant en lecture seule, sans rien y installer. Géré depuis le panneau « Hôtes SSH ».
              </li>
            </ul>
          </Section>

          <Section n="03" title="Alertes narratives et prévision">
            <p>
              Une alerte ne se contente pas d'un seuil : elle énonce un diagnostic. Par exemple « fuite
              mémoire probable, le job nightly-backup consomme 14 Go, saturation estimée dans 1 min ». La
              prévision repose sur une régression linéaire de l'historique récent, visible dans le détail
              de l'hôte.
            </p>
            <p>
              Une fois authentifié, vous pouvez acquitter une alerte. Les actions destructives (arrêt de
              processus) restent volontairement hors périmètre, par choix de sécurité.
            </p>
          </Section>

          <Section n="04" title="Tâches planifiées">
            <p>
              Le planificateur interne exécute des tâches récurrentes sûres (snapshot du parc, digest des
              alertes, purge) selon une expression cron standard. Chaque tâche affiche son dernier résultat
              et son horodatage. Création et exécution manuelle nécessitent une session active.
            </p>
          </Section>

          <Section n="05" title="Sécurité">
            <p>
              Les actions d'opérateur sont protégées par un mot de passe et une authentification à deux
              facteurs (TOTP). Sans session, l'interface reste en lecture seule : on observe, on ne modifie
              rien. Aucune commande exécutée à distance n'est destructive.
            </p>
          </Section>
        </div>

        <footer className="mt-6 flex flex-wrap gap-5 border-t border-line pt-6 text-sm text-muted">
          <a href="https://github.com/iannis-walter/HyperionV2" target="_blank" rel="noreferrer" className="hover:text-white">
            Code source ↗
          </a>
          <a href="https://github.com/iannis-walter/HyperionV2/blob/main/docs/ARCHITECTURE.md" target="_blank" rel="noreferrer" className="hover:text-white">
            Architecture ↗
          </a>
          <a href="https://github.com/iannis-walter/HyperionV2/blob/main/docs/DESIGN.md" target="_blank" rel="noreferrer" className="hover:text-white">
            Design system ↗
          </a>
        </footer>
      </div>
    </motion.div>
  );
}
