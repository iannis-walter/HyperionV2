# 📐 Architecture — Hyperion

Ce document explique **comment** Hyperion est construit et **pourquoi** chaque choix a été fait. C'est aussi un objet de portfolio : il montre la capacité à raisonner sur une UI temps réel, pas seulement à la coder.

## Vue d'ensemble

```
                          monorepo (npm workspaces)
┌───────────────────────────────────────────────────────────────────────┐
│                                                                         │
│  packages/shared            apps/server                  apps/web       │
│  ┌──────────────┐           ┌────────────────────┐       ┌────────────┐ │
│  │ Types & schémas│ ◀──────  │  Simulateur        │       │  React     │ │
│  │ Metric, Alert, │  import  │  d'incidents       │       │  Vite/TS   │ │
│  │ Host, WSMessage│ ──────▶  │  (N hôtes, seed)   │       │  Tailwind  │ │
│  └──────────────┘    import  ├────────────────────┤  WS   │  Framer    │ │
│                              │  Store mémoire     │ ────▶ │  uPlot     │ │
│                              │  (ring buffer 24h) │       │  Zustand   │ │
│                              ├────────────────────┤  REST │            │ │
│                              │  Moteur de règles  │ ◀──── │            │ │
│                              │  d'alerte          │       └────────────┘ │
│                              ├────────────────────┤                     │
│                              │  Fastify (REST)    │                     │
│                              │  ws (WebSocket)    │                     │
│                              │  Notifier (Slack)  │                     │
│                              └────────────────────┘                     │
└───────────────────────────────────────────────────────────────────────┘
```

## Flux de données

1. **Simulateur** — génère, pour chaque hôte simulé, un échantillon de métriques toutes les secondes (CPU, mémoire, disque, réseau, température). Il modélise des *incidents* déterministes (fuite mémoire, pic CPU, saturation disque) à partir d'une **seed fixe** → démo reproductible.
2. **Store mémoire** — chaque échantillon est rangé dans un **ring buffer** par hôte (fenêtre glissante de 24 h, déjà downsamplée). Pas de base externe au MVP : la simplicité d'install (`docker compose up`) est un argument produit.
3. **Moteur de règles** — à chaque tick, évalue les règles (`CPU > 90 % pendant 2 min`, `mémoire en hausse soutenue`, …). Quand une règle se déclenche, il produit une **alerte enrichie** : sévérité + *cause probable* + *horizon de saturation* (la phrase narrative).
4. **Transport** :
   - **WebSocket** pousse en continu les métriques live + les événements d'alerte (open/resolved).
   - **REST** sert l'historique (au chargement d'une page détail) et la config des règles.
5. **Web** — un client WebSocket résilient alimente un store Zustand ; les composants dérivent leur état (risk level, tri) et `uPlot` rend les courbes.
6. **Notifier** — en parallèle de l'UI, les alertes critiques partent vers un webhook (Slack au MVP).

## Modèle de données (dans `packages/shared`)

```ts
type HostId = string;

interface MetricSample {
  hostId: HostId;
  ts: number;            // epoch ms
  cpu: number;           // 0..100 (%)
  memUsed: number;       // octets
  memTotal: number;      // octets
  diskUsed: number;      // octets
  diskTotal: number;     // octets
  netRxBps: number;      // octets/s
  netTxBps: number;      // octets/s
  tempC: number;         // °C
}

type RiskLevel = 'healthy' | 'warning' | 'critical';

interface Host {
  id: HostId;
  name: string;
  role: 'web' | 'db' | 'cache' | 'worker' | 'edge';
  status: 'online' | 'offline';
  risk: RiskLevel;
  last: MetricSample | null;
}

interface Alert {
  id: string;
  hostId: HostId;
  metric: 'cpu' | 'mem' | 'disk' | 'net' | 'temp';
  severity: 'warning' | 'critical';
  // le cœur du produit : un diagnostic, pas un seuil brut
  narrative: string;          // « Le job nightly-backup consomme 8,2 Go (+12 %/min)… »
  etaSaturation?: number;     // epoch ms estimé, si applicable
  openedAt: number;
  resolvedAt?: number;
  state: 'open' | 'resolved' | 'archived';
}

// Messages WebSocket (discriminés par `type`)
type WSMessage =
  | { type: 'snapshot'; hosts: Host[] }                 // état initial à la connexion
  | { type: 'metrics'; samples: MetricSample[] }        // tick live (batch multi-hôtes)
  | { type: 'alert'; alert: Alert }                     // ouverture/MAJ d'alerte
  | { type: 'host_status'; hostId: HostId; status: 'online' | 'offline' };
```

Le partage de ces types entre serveur et web (un seul `packages/shared`) garantit qu'un changement de contrat **casse la compilation des deux côtés** — pas de dérive silencieuse.

## Décisions techniques & justifications

| Décision | Pourquoi | Alternative écartée |
|---|---|---|
| **uPlot** pour les graphes | Rendu canvas ultra-léger, pensé pour le streaming haute fréquence ; tient 60 fps avec plusieurs séries. | Recharts/Chart.js : SVG, repaint coûteux, rament en temps réel. |
| **WebSocket** (pas SSE) | Besoin bidirectionnel à terme (config de règles, actions) et batching fin des ticks. | SSE : unidirectionnel, suffisant au MVP mais ferme la porte aux actions. |
| **Zustand** | État global temps réel simple, sélecteurs granulaires → re-renders ciblés sous flux à 1 Hz × N hôtes. | Redux : boilerplate sans bénéfice ici. |
| **Ring buffer mémoire** | Démo zéro-config, install instantanée ; la persistance long terme est une feature roadmap, pas MVP. | TimescaleDB d'emblée : complexité d'install qui dilue le propos. |
| **Fastify** | Démarrage rapide, schémas typés, bon citoyen TS. | Express : moins typé, plus verbeux. |
| **Simulateur intégré** | La démo doit tourner *sans vraies machines* ; un incident scénarisé et reproductible vaut mieux qu'un `top` réel ennuyeux. | Agent réel : reporté en roadmap (vrai sujet à part entière). |
| **Lecture seule au MVP** | Exposer `kill process` / `blocage IP` via web sans auth forte = surface d'attaque. On enlève le danger sans rien perdre du narratif. | Actions destructives day 1 : risque sécurité contre-productif en portfolio. |

## Les détails « durs » du temps réel (là où se prouve le niveau)

Ce sont les points que je soigne explicitement — ils distinguent un dashboard jouet d'un dashboard crédible :

- **Reconnexion WebSocket** — backoff exponentiel + reprise propre ; à la reconnexion, le serveur renvoie un `snapshot` pour resynchroniser l'état complet.
- **Hôte `offline`** — détection par absence de tick (timeout) ; la carte passe en état neutre « offline » plutôt que de geler sur la dernière valeur (mensonge visuel).
- **Backpressure** — les ticks sont **batchés** (un message `metrics` regroupe tous les hôtes d'un tick) ; côté client, les mises à jour du store sont *coalescées* sur `requestAnimationFrame` pour ne pas re-rendre plus vite que l'écran.
- **Downsampling** — l'historique est borné en points par fenêtre ; au-delà, agrégation (min/max/avg par bucket) pour garder les graphes lisibles et légers.
- **État dérivé, pas dupliqué** — le `RiskLevel` et le tri de la grille sont *calculés* depuis les métriques, jamais stockés séparément → pas d'incohérence possible.

## Structure du monorepo

```
HyperionV2/
├── package.json            # workspaces + scripts dev/build orchestrés
├── docker-compose.yml
├── packages/
│   └── shared/             # types & schémas partagés (source de vérité du contrat)
├── apps/
│   ├── server/             # Fastify + ws + simulateur + règles + notifier
│   │   └── src/
│   │       ├── index.ts
│   │       ├── simulator/  # génération métriques + incidents (seed)
│   │       ├── store/      # ring buffer
│   │       ├── rules/      # moteur d'alerte + narratives
│   │       ├── ws/         # hub WebSocket (snapshot, broadcast, backpressure)
│   │       └── notify/     # webhook Slack
│   └── web/                # React + Vite + Tailwind + Framer Motion + uPlot
│       └── src/
│           ├── store/      # Zustand + client WS résilient
│           ├── components/ # HostGrid, RiskCard, LiveChart, AlertFeed…
│           └── theme/      # tokens couleur risk (healthy/warning/critical)
└── docs/
    ├── ARCHITECTURE.md
    └── DEMO_STORYBOARD.md
```

## Agent réel et canal d'ingestion

Le serveur expose deux canaux WebSocket sur le même port (routage manuel de l'`upgrade` par chemin) :

- `/ws` — diffusion **serveur → dashboards** (métriques live, alertes).
- `/ingest` — ingestion **agents → serveur** (`apps/agent`).

Un **agent réel** (`@hyperion/agent`) lit les métriques système de sa machine (CPU via delta des temps `os.cpus()`, mémoire `os`, disque `fs.statfs`, réseau `/proc/net/dev` sous Linux) et les pousse avec le protocole `AgentMessage` (`register` puis `sample`). Le serveur traite agents réels et simulateur par **le même chemin d'ingestion** (`ingest()`), donc le dashboard ne fait aucune différence. Un agent qui se déconnecte fait passer son hôte `offline`.

> Note : sous macOS, `os.freemem()` sous-estime la mémoire libre (cache agressif) → le % mémoire d'un agent macOS paraît élevé. Sous Linux (cible réelle), la lecture est fidèle.

### Trois voies d'alimentation, un seul chemin d'ingestion

Hyperion sait alimenter ses métriques de trois façons, qui convergent toutes vers la même fonction `ingest()` :

1. **Simulateur** intégré (démo zéro-config).
2. **Agent réel** poussant en WebSocket (`/ingest`).
3. **Collecte agentless en SSH** (`apps/server/src/ssh`) : le serveur se connecte à un hôte distant et lit ses métriques **en lecture seule** (`/proc/stat`, `/proc/meminfo`, `df`, `/proc/net/dev`) — rien n'est installé ni modifié sur la cible. Les parsers sont des fonctions pures, testées contre des fixtures `/proc`. Configuré par `HYPERION_SSH_HOSTS`.

Côté dashboard, ces trois sources sont indistinguables.

## Évolutions (roadmap technique)

- Persistance **TimescaleDB** derrière le ring buffer (même API de lecture) pour le très long terme.
- **Auth + 2FA** et actions de remédiation sécurisées (réactivation des boutons « Tuer le process »).
- **Prévision de saturation** par un vrai modèle de série temporelle (backtesté), remplaçant l'extrapolation linéaire du MVP.
