# Déploiement

Hyperion se déploie en deux morceaux : le **frontend statique** sur Vercel et le
**backend temps réel** sur Fly.io (le serveur a besoin d'un process persistant
pour le WebSocket, la boucle temps réel, SQLite et SSH, incompatibles avec le
serverless de Vercel).

```
Navigateur ── HTTPS/WSS ──▶ Vercel (front statique)
                              │  VITE_API_URL
                              ▼
                            Fly.io (backend Fastify + WebSocket)
```

## 1. Backend sur Fly.io

Pré-requis : un compte Fly et `flyctl` (`curl -L https://fly.io/install.sh | sh`).

```bash
fly auth login
# Depuis la racine du repo (le fly.toml et apps/server/Dockerfile y sont) :
fly launch --no-deploy          # détecte fly.toml, choisis un nom d'app unique
fly deploy
```

Récupère l'URL publique (ex. `https://hyperion-server.fly.dev`) :

```bash
fly status            # ou fly open
```

Notes :
- Le serveur écoute sur `PORT` (3001), exposé en HTTPS/WSS par Fly.
- CORS est permissif (`origin: true`) : le domaine Vercel est accepté.
- 2FA : sans `HYPERION_TOTP_SECRET`, un secret est généré au démarrage et logué
  (`fly logs`). En prod, fixe-le : `fly secrets set HYPERION_TOTP_SECRET=... HYPERION_PASSWORD=...`.
- Persistance optionnelle : créer un volume puis `HYPERION_DB=/data/hyperion.db`.

## 2. Frontend sur Vercel

Le build est piloté par `vercel.json` (build de `apps/web`, sortie `apps/web/dist`).

Renseigne l'URL du backend **avant le build** via la variable `VITE_API_URL` :

- soit dans les *Environment Variables* du projet Vercel,
- soit en committant `apps/web/.env.production` :

```
VITE_API_URL=https://hyperion-server.fly.dev
```

Puis déploie (connexion du repo GitHub à Vercel, ou `vercel --prod`).

En **dev local**, `VITE_API_URL` est vide : les requêtes passent par le proxy
Vite (`/api`, `/ws` → `localhost:3001`), rien à configurer.

## Vérification

- `https://<app>.fly.dev/api/health` renvoie `{"ok":true}`.
- Le dashboard Vercel se connecte (badge « en direct »), les incidents défilent.
