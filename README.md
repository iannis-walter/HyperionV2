<div align="center">

# 🌅 Hyperion

### Le monitoring qui *met en scène* l'incident, au lieu de te noyer sous 200 métriques.

**Ce qui ne va pas. Pourquoi. Ce que ça menace.** En temps réel, en clair.

<!-- Remplacer par le GIF de la démo (voir docs/DEMO_STORYBOARD.md) -->
![Démo Hyperion](docs/assets/demo.gif)

[🎬 Démo live](https://hyperion-v2-web.vercel.app) · [📐 Architecture](docs/ARCHITECTURE.md) · [🎞️ Storyboard démo](docs/DEMO_STORYBOARD.md)

> Front déployé sur **Vercel**, backend temps réel sur **Fly.io** (`hyperionv2.fly.dev`).
> ⚠️ Le backend tournait sur l'essai gratuit de Fly.io, aujourd'hui terminé : la démo en ligne n'affiche plus de données. Le projet tourne en local, voir [Démarrage rapide](#démarrage-rapide).

[![CI](https://github.com/iannis-walter/HyperionV2/actions/workflows/ci.yml/badge.svg)](https://github.com/iannis-walter/HyperionV2/actions/workflows/ci.yml)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![WebSocket](https://img.shields.io/badge/Realtime-WebSocket-444)
![Fastify](https://img.shields.io/badge/Fastify-Node-000?logo=fastify)
![License](https://img.shields.io/badge/license-MIT-green)

</div>

---

## Le problème

Les outils de monitoring classiques (Nagios, Zabbix, et même Grafana brut) sont **fonctionnellement complets mais visuellement morts**. Face à un mur de 200 courbes, un humain met de longues secondes — sous stress, en pleine nuit — à répondre à la seule question qui compte : *« Est-ce grave, et qu'est-ce que je fais ? »*

Hyperion inverse la priorité : il ne te montre pas *toutes* les données, il te montre **l'histoire de l'incident**.

## L'idée

> Une zone qui passe au rouge pulsant se comprend sans la lire.
> Une alerte qui dit *« Le job de backup mange 8 Go — résorption dans ~12 min. Surveiller ou tuer ? »* vaut mille seuils dépassés.

Hyperion est un dashboard de supervision **temps réel** pour parc de serveurs, conçu autour d'un principe : **chaque pixel porte une information actionnable**. L'esthétique n'est pas du vernis — c'est de l'économie d'attention cognitive.

## Fonctionnalités (MVP)

- 📡 **Monitoring temps réel multi-hôtes** — CPU, mémoire, disque, réseau, température, poussés en continu par WebSocket.
- 📈 **Graphes temps réel fluides** sous charge (rendu `uPlot`, 60 fps, downsampling propre).
- 🚨 **Risk zones animées** — transition douce vert → orange → rouge pulsant, lisible d'un coup d'œil.
- 🧠 **Alertes narratives contextuelles** — pas « CPU 92 % » mais une phrase qui explique la cause probable et l'horizon.
- 🔔 **Alerting sur seuils** — règles configurables → notifications (Slack / webhook / email).
- 🔌 **Reconnexion résiliente** — gestion propre des hôtes `offline`, du backpressure et de la reprise de flux.

> 🧪 La démo embarque un **simulateur d'incidents** (fuite mémoire, pic CPU, saturation disque) : tout tourne sans installer le moindre agent sur de vraies machines.

## Pourquoi pas simplement Grafana / Netdata ?

| | Grafana / Netdata | **Hyperion** |
|---|---|---|
| Cible | Ingénieur qui *construit* ses dashboards | Humain qui doit *décider vite* |
| Lecture | Mur de métriques, à interpréter | Récit de l'incident, déjà interprété |
| Install | Stack à configurer | `docker compose up`, zéro-config |
| Parti pris | Exhaustivité | **Lisibilité & priorisation** |

Hyperion ne cherche pas à *remplacer* un Prometheus en production — il explore **l'expérience utilisateur du monitoring**, terrain que les outils historiques ont délaissé. C'est un projet de **conception d'interface temps réel**, pas un énième clone de TSDB.

## Stack

**Frontend** (le cœur du projet)
- React 18 + TypeScript + Vite
- Tailwind CSS + **Framer Motion** (les transitions *sont* le produit)
- **uPlot** pour les graphes temps réel haute fréquence
- Zustand (état) — pas de Redux, volontairement

**Backend**
- Node + TypeScript + **Fastify**
- `ws` pour le WebSocket temps réel
- Moteur de règles d'alerte + **simulateur d'incidents** intégré

**Infra**
- npm workspaces (monorepo) · Docker Compose · CI GitHub Actions

➡️ Détails et justifications dans [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Démarrage rapide

```bash
# Pré-requis : Node 18+
npm install
npm run dev
# → web : http://localhost:5173   ·   api : http://localhost:3001
```

Le serveur démarre avec quelques hôtes simulés ; ouvre le dashboard et observe les incidents se déclencher.

**Variables d'environnement (serveur, toutes optionnelles) :**

| Variable | Effet |
|---|---|
| `PORT` | Port HTTP/WS (défaut `3001`). |
| `HYPERION_DB` | Chemin d'une base SQLite (ex. `./hyperion.db`) → active la persistance durable de l'historique. Absent = 100 % en mémoire. |
| `SLACK_WEBHOOK_URL` | Webhook Slack pour les alertes critiques. Absent = log en console. |
| `HYPERION_PASSWORD` | Mot de passe opérateur (défaut `hyperion`). |
| `HYPERION_TOTP_SECRET` | Secret 2FA en base32. Absent = généré au démarrage (l'URI `otpauth://` est affiché en console pour le scanner dans un authenticator). |

> 🔐 **Auth + 2FA** : les actions d'opérateur (ex. *acquitter une alerte*) sont gâtées derrière une authentification mot de passe + **TOTP** (RFC 6238, implémenté maison, testé contre les vecteurs officiels). Les actions **destructives** (kill process) restent volontairement en roadmap : elles exigent un agent de contrôle et une exécution sécurisée.

**Superviser une vraie machine (agent) :**

Le serveur accepte des agents réels en plus du simulateur, sur le canal `ws://…/ingest`. L'agent lit les métriques système réelles (CPU, mémoire, disque, réseau) et les pousse avec le même protocole :

```bash
# Sur la machine à superviser (même protocole que le simulateur) :
HYPERION_SERVER=ws://mon-serveur:3001 HYPERION_ROLE=worker npm run agent
```

| Variable agent | Effet |
|---|---|
| `HYPERION_SERVER` | URL du serveur (défaut `ws://localhost:3001`). |
| `HYPERION_ROLE` | `web`/`db`/`cache`/`worker`/`edge` (défaut `worker`). |
| `HYPERION_HOST` | Nom affiché (défaut `os.hostname()`). |
| `HYPERION_MOUNT` | Point de montage surveillé (défaut `/`). |

**Superviser sans agent, en SSH (lecture seule) :**

Pour les machines où l'on ne veut rien installer, le serveur peut collecter les métriques **en SSH, en lecture seule** (lecture de `/proc`, `df` — aucune écriture, aucune commande destructive). Configurer via `HYPERION_SSH_HOSTS` (JSON) :

```bash
HYPERION_SSH_HOSTS='[{"id":"box-1","name":"box-1","role":"edge","host":"10.0.0.5","port":22,"username":"ops","privateKey":"-----BEGIN..."}]' npm run dev:server
```

Un hôte de démo Linux + sshd est fourni : `docker compose --profile ssh-demo up`.

## Architecture en un coup d'œil

```
┌──────────────┐   métriques 1/s   ┌──────────────┐   WebSocket   ┌──────────────┐
│  Simulateur  │ ────────────────▶ │   Serveur    │ ────────────▶ │  Dashboard   │
│ d'incidents  │                   │  Fastify+ws  │   live + REST │  React/uPlot │
│ (N hôtes)    │                   │  règles +    │ ◀──────────── │  risk zones  │
└──────────────┘                   │  historique  │   historique  │  alertes     │
                                    └──────────────┘               └──────────────┘
```

## Roadmap

Volontairement **hors du MVP** pour garder le projet fini et net plutôt qu'ambitieux à 60 % :

- [x] **Agent réel** (binaire léger) qui supervise de vraies machines via le canal `/ingest`. ✅
- [x] **Persistance** durable de l'historique (SQLite). ✅
- [x] **Détection d'hôte offline** (liveness). ✅
- [x] **Authentification + 2FA (TOTP)** et action d'opérateur sûre gâtée (acquittement d'alerte). ✅
- [x] **Prévision de saturation** par régression linéaire (mémoire/disque). ✅
- [ ] Actions de remédiation **destructives** (kill process / nice) — nécessitent un agent de contrôle + exécution sécurisée. *Roadmap par choix de sécurité.*
- [ ] Multi-utilisateur et rôles.
- [x] **Supervision distante multi-machines via SSH** (agentless, lecture seule). ✅
- [x] **Tâches récurrentes** (scheduler interne avec parser cron maison). ✅
- [ ] Historique très long terme (TimescaleDB) ; gestion du crontab système distant.

> Ces fonctions sont listées comme **vision**, pas comme dette : le MVP est complet et démontrable sans elles.

## Licence

MIT — voir [LICENSE](LICENSE).
