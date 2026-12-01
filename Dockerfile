# syntax=docker/dockerfile:1.7
#
# Image de Brandself (D1) : UN Dockerfile, DEUX cibles construites en CI (jamais sur le VPS : le build dépasse 2 Go de mémoire).
#   - cible `app`    : sortie Nitro (`.output`) seule, image minimale, utilisateur non root, HEALTHCHECK /api/health.
#   - cible `outils` : code + dépendances complètes (tsx, drizzle-kit) pour le worker, les migrations et les scripts
#                      d'exploitation (admin:creer, sauvegarde:battement). Le worker tourne avec tsx (worker/index.ts
#                      importe server/ et shared/ en TypeScript) : il n'a pas de sortie compilée, d'où une cible dédiée
#                      plutôt qu'un seul gros artefact embarquant les deux points d'entrée.
# Versions alignées sur la CI : Node 22, pnpm 11 (voir .github/workflows/ci.yml).
#
# Noms d'image (MÊME valeur que `IMAGE` dans .github/workflows/image.yml, deploy/docker-compose.test.yml, deploy/deploy-test.sh et
# docs/deploiement-test.md) : cible `app` -> ghcr.io/<proprietaire>/brandself ; cible `outils` -> ghcr.io/<proprietaire>/brandself-outils.
#
# Construction locale de contrôle (déconseillée sur le VPS) :
#   docker build --target app -t brandself:local .
#   docker build --target outils -t brandself-outils:local .

ARG NODE_VERSION=22
ARG PNPM_VERSION=11

FROM node:${NODE_VERSION}-bookworm-slim AS base
ARG PNPM_VERSION
ENV PNPM_HOME=/pnpm
ENV PATH=${PNPM_HOME}:${PATH}
RUN npm install -g pnpm@${PNPM_VERSION} && npm cache clean --force
WORKDIR /app

# --- Dépendances (couche mise en cache tant que le verrou ne change pas) ---
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# `--ignore-scripts` : le `postinstall` (nuxt prepare) a besoin du code source ; il est lancé à l'étape suivante.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store pnpm install --frozen-lockfile --ignore-scripts

# --- Source + préparation Nuxt (génère .nuxt/tsconfig.json, nécessaire à tsx) ---
FROM deps AS fonte
COPY . .
# Tolérant : `nuxt prepare` n'exige pas d'environnement complet (shared/env.ts, COMMANDES_SANS_ENV).
RUN pnpm exec nuxt prepare

# --- Build de production ---
FROM fonte AS build
# Valeurs FACTICES, non secrètes, nécessaires à la seule validation du build (shared/env.ts, même principe que la CI).
# Elles ne sont PAS dans l'image finale (étapes distinctes) ; les vraies valeurs viennent de /opt/brandself/.env à l'exécution.
# `ADMIN_HOST`, `NUXT_PUBLIC_SITE_URL` et `googleActif` sont figés au build dans runtimeConfig.public ; les surcharges
# d'exécution NUXT_PUBLIC_* de deploy/env.production.example rendent l'image indépendante de l'hôte.
ARG BUILD_NUXT_PUBLIC_SITE_URL=https://jesuis.komerce.store
ARG BUILD_ADMIN_HOST=admin-jesuis.komerce.store
ARG APP_VERSION=inconnue
ENV NODE_ENV=production \
    DATABASE_URL=postgresql://build:build@localhost:5432/build \
    REDIS_URL=redis://localhost:6379/0 \
    NUXT_BETTER_AUTH_SECRET=build-factice-non-secret-0000000000000000 \
    RESEND_API_KEY=re_build_factice \
    EMAIL_EXPEDITEUR="Build <build@example.test>" \
    MEDIAS_CACHE_REFRESH_SECRET=0000000000000000000000000000000000000000000000000000000000build01 \
    ESSAI_EMPREINTE_SECRET=1111111111111111111111111111111111111111111111111111111build-essai \
    NUXT_PUBLIC_SITE_URL=${BUILD_NUXT_PUBLIC_SITE_URL} \
    ADMIN_HOST=${BUILD_ADMIN_HOST} \
    NODE_OPTIONS=--max-old-space-size=6144
RUN pnpm build

# --- Cible `app` : Nitro seul ---
FROM node:${NODE_VERSION}-bookworm-slim AS app
ARG APP_VERSION=inconnue
LABEL org.opencontainers.image.title="brandself" \
      org.opencontainers.image.version="${APP_VERSION}"
ENV NODE_ENV=production \
    NITRO_HOST=127.0.0.1 \
    NITRO_PORT=3000 \
    PORT=3000 \
    MEDIAS_DIR=/data/medias
WORKDIR /app
# Dossier des médias créé AVANT le volume nommé : Docker copie propriétaire et droits dans un volume neuf.
RUN mkdir -p /data/medias && chown -R node:node /data
# Code en root:root (lecture seule pour `node`) : un processus compromis ne peut pas réécrire l'application. Seul /data (médias) appartient à node.
COPY --from=build /app/.output ./.output
USER node
EXPOSE 3000
# Node seul (pas de curl dans l'image). L'écoute est sur 127.0.0.1 du conteneur : le relais de
# deploy/docker/relais.conf (même espace réseau) la rend joignable par nginx et préserve l'IP cliente.
HEALTHCHECK --interval=15s --timeout=5s --start-period=40s --retries=5 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", ".output/server/index.mjs"]

# --- Cible `outils` : worker, migrations, scripts d'exploitation ---
FROM base AS outils
ARG APP_VERSION=inconnue
LABEL org.opencontainers.image.title="brandself-outils" \
      org.opencontainers.image.version="${APP_VERSION}"
ENV NODE_ENV=production \
    MEDIAS_DIR=/data/medias
RUN mkdir -p /data/medias && chown -R node:node /data
# Code en root:root, lecture seule pour `node` (seul /data est inscriptible).
COPY --from=fonte /app /app
USER node
# Commande par défaut = le worker (équivalent de `pnpm worker`, sans --env-file : les variables viennent de Compose).
CMD ["node", "node_modules/tsx/dist/cli.mjs", "worker/index.ts"]
