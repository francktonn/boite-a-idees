# 🎪 Boîte à suggestions du stream

Les viewers glissent leurs idées dans la boîte, le streamer tire au sort.
Hébergé sur **Vercel**, données stockées dans **Neon** (Postgres, gratuit).

```
public/index.html   → la page (front)
api/state.js        → nombre d'idées + date du dernier tirage (public, mis en cache 5 s)
api/ideas.js        → lister / ajouter / retirer des idées
api/draw.js         → tirage au sort (streamer uniquement)
api/overlay.js      → idée tirée, pour l'overlay OBS (clé dédiée)
lib/                → connexion Neon (tables créées automatiquement) + utilitaires
```

## Déploiement

1. **Mets le dossier sur GitHub** (nouveau dépôt, puis « Add file → Upload files »,
   ou `git init && git push`).
2. Sur [vercel.com](https://vercel.com) : **Add New → Project**, importe le dépôt.
   Laisse tous les réglages par défaut (Framework : *Other*), puis **Deploy**.
3. **Relie ta base Neon au projet** : dans le projet Vercel, onglet **Storage**,
   connecte ta base Neon (ou crée-la depuis là). Vercel ajoute tout seul la variable
   `DATABASE_URL`. Si tu as créé la base directement sur neon.tech, ajoute toi-même
   `DATABASE_URL` (chaîne de connexion « pooled ») dans les variables d'environnement.
   Rien d'autre à faire : les tables sont créées automatiquement à la première requête.
4. Onglet **Settings → Environment Variables** : ajoute
   `STREAMER_PASSWORD` = un mot de passe **long** de ton choix.
5. Onglet **Deployments → ⋯ → Redeploy** pour que les variables soient prises en compte.

C'est en ligne. Sur la page, en bas : **🔑 Accès streamer** → saisis ton mot de
passe → l'onglet « Streamer » apparaît (tirage + liste complète des idées).

## Fonctionnement

- Les idées sont totalement anonymes (aucun pseudo n’est demandé ni stocké). Chaque viewer reçoit un identifiant anonyme (stocké dans son navigateur) : 3 idées
  max par personne, et il peut retirer les siennes. Un viewer ne voit que ses idées.
- Le streamer (mot de passe) voit tout, retire n'importe quelle idée et tire au sort.
  L'idée tirée sort de la boîte.
- L'idée tirée (et l'animation « TA-DAAA ! ») n'est visible qu'en mode streamer.
  Le serveur n'envoie pas son texte aux viewers.

## Overlay OBS

1. En mode streamer, carte **🎥 Overlay OBS** → **Copier le lien**.
2. Dans OBS : **Sources → + → Navigateur**, colle le lien, 1920 × 1080.
   Coche « Contrôler l'audio via OBS » pour gérer le son dans le mixeur.
3. Pour tester et placer la source : clic droit → **Interagir**, puis clique dans la fenêtre.

L'overlay reste invisible jusqu'au prochain tirage. Garde le lien secret : il donne
accès à l'idée tirée. Changer `STREAMER_PASSWORD` invalide l'ancien lien.

## Test en local (optionnel)

```bash
npm i -g vercel
npm install
vercel link        # relie au projet
vercel env pull    # récupère les variables
vercel dev
```

## Limites à connaître

- Le mot de passe streamer n'a pas de limite d'essais : choisis-en un long.
- Les viewers ne sont identifiés que par leur navigateur : quelqu'un qui vide ses
  données ou change d'appareil peut proposer 3 nouvelles idées.
