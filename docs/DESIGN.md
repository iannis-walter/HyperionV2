# Design System — Hyperion

> Registre : **product** (le design sert l'outil). Concept directeur :
> **la couleur saturée est réservée au danger.** Tant que le parc va bien,
> l'interface est quasi monochrome et calme ; un hôte à risque devient le seul
> point coloré de l'écran et capte l'œil immédiatement. La couleur EST l'alarme.

## 1. Atmosphère

Scène physique qui fixe le thème : *un ingénieur d'astreinte balaie un écran mural
dans une salle d'ops faiblement éclairée, à 2h, et doit repérer le seul hôte qui
se dégrade dans un champ d'hôtes sains — sans lire une seule étiquette.*

→ Sombre, mais **pas** le bleu-observabilité réflexe. Charcoal **chaud** (teinte
rouge-orangé très faible), comme un voyant qui couve. Dense mais aéré (densité 5),
asymétrie modérée, mouvement sobre et net.

## 2. Couleurs (OKLCH)

Neutres volontairement désaturés ; la saturation n'apparaît que pour le risque.

- **Canvas** `oklch(0.165 0.008 50)` — fond charcoal chaud
- **Panel** `oklch(0.205 0.008 50)` — surfaces de carte
- **Panel-Hi** `oklch(0.245 0.009 50)` — survol / sélection
- **Line** `oklch(0.30 0.008 50)` — bordures 1px
- **Texte** `oklch(0.95 0.006 70)` / **Muted** `oklch(0.66 0.012 60)`
- **Sain** `oklch(0.74 0.085 165)` — basse chroma, **recède**
- **Attention** `oklch(0.80 0.135 75)` — ambre, éclate
- **Critique** `oklch(0.66 0.20 25)` — rouge, alarme

Jamais `#000`/`#fff`. Pas de bleu décoratif, pas de néon, pas de glow.
Composition d'alpha via `color-mix(in oklab, … %, transparent)` (jamais d'alpha hex sur OKLCH).

## 3. Typographie

- **Display / UI** : **Geist** — graisses 400–600, tracking serré, hiérarchie par
  poids + couleur, pas par taille géante.
- **Mono** : **Geist Mono** — toutes les métriques, timestamps, expressions cron.
  `font-variant-numeric: tabular-nums` pour l'alignement vertical des chiffres.
- Bannis : Inter, polices système génériques, serif (dans un dashboard).

## 4. Composants

- **Cartes d'hôte** : bordure pleine 1px. **Jamais de liseré latéral coloré**
  (anti-pattern). Au repos → neutre, légèrement en retrait (opacité 0.9, ligne
  désaturée). À risque → bordure colorée + léger wash `color-mix` + (critique)
  halo pulsé. Pression `scale(0.985)`, survol `translateY(-3px)`.
- **Boutons** : plats, pas de glow. Feedback tactile `active:scale(0.97)`,
  transitions `transform`/couleur en `ease-out` 150ms.
- **Alertes** : carte bordée teintée par sévérité (pas de liseré), pastille +
  libellé, narration en clair, actions gâtées par l'auth.
- **Graphes** : uPlot canvas, ligne désaturée au repos, couleur de risque sinon.
- **État vide** : phrase posée (« Le parc est calme »), pas d'emoji.

## 5. Layout

- Grille CSS `1 / 2 / 3` colonnes, collapse mono-colonne < 768px.
- Conteneur max 1400px centré, padding généreux, rythme vertical varié.
- **Aucun chevauchement** : chaque élément occupe sa zone. (Le tri réactif des
  cartes se fait par opacité/position sans superposition.)

## 6. Motion (Emil Kowalski)

- Courbes fortes : `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`.
- Durées UI < 300ms ; `ease-out` à l'entrée, jamais `ease-in`.
- N'anime que `transform` / `opacity`. Halo pulsé en `box-shadow` sur pseudo.
- `prefers-reduced-motion` : on coupe le mouvement, on garde l'opacité.
- Pas de `scale(0)` à l'entrée ; overlay détail glisse depuis son bord.

## 7. Anti-patterns bannis

Pas d'emoji décoratif · pas d'Inter · pas de `#000`/`#fff` · pas de liseré latéral
coloré · pas de gradient-text · pas de glow néon · pas de bleu-observabilité réflexe ·
pas de grille de cartes strictement identiques sans hiérarchie · pas de tiret cadratin
dans la copie · pas de chevauchement.
