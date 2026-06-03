# 🎞️ Storyboard de la démo — Hyperion

> **Objectif** : une vidéo de **75 secondes** qui fait dire au spectateur *« j'aimerais avoir ça sur mes serveurs »* — sans qu'il lise une seule ligne de doc.
> Format : capture d'écran fluide (OBS, 60 fps, 1920×1080), exportée aussi en **GIF de ~8 s** (le pic dramatique) pour le haut du README.

## Principe narratif

Un seul arc, lisible par tout le monde : **calme → menace silencieuse → révélation → résolution → retour au calme.** C'est la structure d'un thriller, appliquée à un incident serveur. Le spectateur doit *ressentir* la tension monter, pas la déduire.

Personnage central de la démo : l'hôte **`web-03`**, victime d'une fuite mémoire causée par un job de backup.

---

## Découpage seconde par seconde

| Temps | À l'écran | Intention | Détail technique mis en valeur |
|---|---|---|---|
| **0:00 – 0:08** | Vue d'ensemble du parc : 6 hôtes en grille, tous **verts**, courbes qui respirent doucement. Titre discret « Hyperion · 6 hosts · all healthy ». | Établir le calme. Montrer que c'est *vivant* (courbes temps réel), pas une capture figée. | Flux WebSocket live, 6 hôtes mis à jour à 1 Hz, animation d'entrée des cartes (Framer Motion). |
| **0:08 – 0:20** | Zoom fluide sur `web-03`. Sa courbe mémoire amorce une **pente ascendante régulière**, encore dans le vert. Rien ne clignote. | Semer la menace **silencieuse** : l'œil attentif voit la dérive avant l'alerte. | Graphe `uPlot` haute fréquence, transition de caméra/layout animée. |
| **0:20 – 0:32** | La mémoire de `web-03` franchit un seuil : sa **risk zone passe vert → orange** par un dégradé animé. La carte se réordonne en tête de grille. | Première bascule visuelle. La couleur *est* l'information. | Risk zone animée (interpolation de couleur), tri réactif de la grille, état dérivé dans le store Zustand. |
| **0:32 – 0:46** | L'orange vire au **rouge pulsant**. Une **carte d'alerte narrative** glisse à droite : *« 🔴 web-03 — Fuite mémoire détectée. Le job `nightly-backup` consomme 8,2 Go (+12 %/min). Saturation estimée dans ~9 min. »* avec deux boutons : **Surveiller** / **Tuer le process** (désactivé, tag *MVP : lecture seule*). | **Le moment waouh.** On ne lit pas un seuil, on lit un *diagnostic*. | Moteur de règles côté serveur qui enrichit l'alerte (cause probable + horizon de saturation), push WebSocket, animation d'entrée de la carte. |
| **0:46 – 0:54** | Toast en bas : *« Alerte envoyée à #ops-alerts (Slack) »*. Mini-aperçu du message Slack formaté. | Montrer la boucle proactive : Hyperion ne fait pas qu'afficher, il *alerte*. | Intégration notification (webhook Slack), file d'alertes. |
| **0:54 – 1:06** | Action de résolution (simulée) : le job fautif s'arrête. La courbe mémoire **redescend en chute nette**. Le rouge reflue vers l'orange. | La résolution est aussi satisfaisante visuellement que la montée était stressante. | Réactivité du flux : la baisse réelle des métriques pilote l'animation, rien n'est scripté côté front. |
| **1:06 – 1:15** | `web-03` repasse **vert**, la carte d'alerte se marque **« Résolu »** et s'archive en douceur. Retour à la vue d'ensemble : 6 hôtes verts. Tagline finale en fondu : *« Vous saurez. Avant que ça casse. »* | Boucler l'arc. Laisser une image de maîtrise et de calme retrouvé. | Cycle de vie complet de l'alerte (open → resolved → archived), transition de sortie. |

---

## Règles de réalisation

- **Aucune souris erratique.** Mouvements lents, intentionnels. Chaque transition de caméra/zoom est motivée.
- **Le son** (optionnel) : un léger drone qui monte avec la tension, coupé net à la résolution. Sinon, silence — jamais de musique de stock.
- **Pas de texte d'explication à l'écran** pendant l'action : l'interface doit se suffire. Les sous-titres viennent éventuellement en post-production.
- **Le GIF du README** = extrait **0:32 → 0:40** (la bascule rouge + apparition de l'alerte narrative). C'est le plan le plus vendeur ; il doit tenir hors contexte.

## Données de la démo

Le simulateur doit produire un scénario **reproductible** (seed fixe) :
- 6 hôtes, profils variés (un web, un db, un cache, etc.).
- `web-03` : fuite mémoire programmée pour démarrer à T+8 s, saturer en ~60 s, puis chute à T+66 s.
- Bruit réaliste sur tous les autres hôtes (micro-variations CPU/réseau) pour que rien ne paraisse figé.

## Checklist avant enregistrement

- [ ] Seed du simulateur figée → scénario identique à chaque prise.
- [ ] Thème sombre, contraste vérifié (les rouges/oranges ressortent).
- [ ] Latence WebSocket faible (enregistrer en local).
- [ ] Curseur agrandi/mis en évidence pour la lisibilité.
- [ ] Export : MP4 1080p60 **+** GIF optimisé < 5 Mo pour le README.
