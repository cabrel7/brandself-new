# Déploiement de l'environnement de test en production (D1)

Brandself en Docker sur le VPS partagé `207.180.201.184` (Ubuntu 24.04, nginx 1.30 stable (dépôt nginx.org) sur l'hôte, HTTP/2 et HTTP/3). Site : `https://jesuis.komerce.store`. Administration : `https://admin-jesuis.komerce.store`. Application : `127.0.0.1:3001`.

Rien n'est exécuté automatiquement : chaque commande est lancée à la main, avec sa vérification. **CD Holding (`cd-holding`, `/opt/cd-holding`, `127.0.0.1:3000`, base `cd_holding`, certificat `chauvierdelor.com`) ne doit jamais être modifié** : aucune étape ci-dessous ne le touche (§13).

Qui : **P** = propriétaire, **M** = moi (l'assistant, sur demande explicite du propriétaire, un pas à la fois), **CI** = GitHub Actions.

Fichiers du dépôt : `Dockerfile`, `.dockerignore`, `.github/workflows/image.yml`, `deploy/docker-compose.test.yml`, `deploy/docker/relais.conf`, `deploy/env.production.example`, `deploy/nginx/jesuis-komerce*.example`, `deploy/{deploy-test,sauvegarde-postgres,restaurer-postgres,verifier-test,verifier-lancement}.sh`, `deploy/nginx/jesuis-pro.conf.example` (préproduction sur `jesuis.pro`, qui remplace `jesuis-komerce*` : voir §16 pour le passage en indexable) ; cache nginx statique : §17, `deploy/nginx/brandself-cache-statique*.conf`.

## 0. Architecture en bref

- Images construites en CI (GHCR). Nom de référence `IMAGE` = `ghcr.io/<proprietaire>/brandself` (cible `app`, Nitro seul) et `IMAGE-outils` (cible `outils` : worker, migrations, scripts). Même valeur dans `.github/workflows/image.yml` (variable `IMAGE`), `etat/image.env`, le Compose, `deploy-test.sh` et ce document. Étiquettes : SHA court et `test` (seul le SHA est déployable). **Jamais de build sur le VPS** (pic mémoire > 2 Go).
- Compose (projet `brandself-test`) : `postgres` 18, `redis` 8 (réseau `backend` interne, aucun port publié), `migrate` (ponctuel, avant tout), `relais` (nginx, propriétaire de l'espace réseau et du port publié), `app` (rejoint l'espace réseau du relais), `worker`. Volumes nommés : `pgdata`, `redisdata`, `medias`.
- Un seul port publié : `127.0.0.1:3001->8080`, porté par `relais` ; `app` le rejoint (`network_mode: service:relais`) et n'écoute que sur son loopback. Raison : `server/utils/client-ip.ts` ne croit `X-Forwarded-For` que si la connexion vient du loopback ; un port publié ordinaire arriverait depuis la passerelle Docker et tous les visiteurs auraient la même IP (limitation de débit, journaux, détection d'abus faussés). Ici nginx se connecte à Nitro depuis le loopback commun. Piège : recréer `relais` coupe l'espace réseau de `app` : toujours `up -d --force-recreate relais app` (`deploy-test.sh` le gère) ; `docker restart <app>` seul est sans risque.
- nginx hôte : deux hôtes, Basic Auth sur tout sauf `/api/health` (public, limité à 1 requête/s par IP). `/api/webhooks/` reste derrière Basic tant que les paiements sont désactivés (à exempter plus tard, voir le commentaire du fichier nginx).

## 1. DNS chez OVH (P)

Créer **uniquement** deux enregistrements A, TTL 300 s :

| Nom | Type | Valeur |
| --- | --- | --- |
| `jesuis.komerce.store` | A | `207.180.201.184` |
| `admin-jesuis.komerce.store` | A | `207.180.201.184` |

**Ne pas toucher** à l'apex, à `www` ni au joker `*.komerce.store` (vers `51.210.246.33`, un autre serveur). Effet du joker : tout nom sans enregistrement propre continue de résoudre vers l'autre serveur ; un enregistrement explicite l'emporte sur le joker pour son nom exact seulement. Les noms déjà interrogés peuvent rester en cache résolveur jusqu'au TTL de l'ancienne réponse (le joker) : attendre avant d'émettre le certificat.

Vérification (M ou P) :

```bash
dig +short jesuis.komerce.store @8.8.8.8          # 207.180.201.184
dig +short admin-jesuis.komerce.store @8.8.8.8    # 207.180.201.184
dig +short autre.komerce.store @8.8.8.8           # 51.210.246.33 (joker intact)
```

## 2. Docker Engine sur le VPS (M, après accord de P)

Méthode officielle apt (Ubuntu 24.04, `noble`). N'installe ni ne redémarre nginx, PostgreSQL ni CD Holding.

```bash
sudo apt-get update && sudo apt-get install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update && sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
# Rotation par défaut des journaux de tous les conteneurs (en plus de celle du fichier Compose) ; live-restore garde les
# conteneurs en vie si le démon redémarre.
printf '{\n  "log-driver": "json-file",\n  "log-opts": { "max-size": "10m", "max-file": "3" },\n  "live-restore": true\n}\n' | sudo tee /etc/docker/daemon.json >/dev/null
sudo systemctl restart docker
# Vérifications :
sudo docker version && sudo docker compose version   # Engine >= 28 exigé : si plus ancien, ne pas continuer
sudo docker run --rm hello-world
systemctl is-active cd-holding nginx postgresql   # trois fois « active » : rien n'a bougé
curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3000/   # CD Holding répond toujours
```

Effets à connaître :
- Docker écrit ses propres règles iptables (chaînes `DOCKER`, `DOCKER-USER`, table `nat`) et active `net.ipv4.ip_forward`. Il ne modifie pas la chaîne `INPUT` : 22/80/443 d'ufw et le 127.0.0.1:3000 de CD Holding sont inchangés.
- **Docker contourne ufw pour les ports publiés** (le trafic publié passe par `FORWARD`, pas par `INPUT`) : c'est pourquoi le Compose ne publie que sur `127.0.0.1`. Règle : ne jamais écrire `ports: - '3001:...'` (toutes interfaces). `verifier-test.sh` le contrôle.
- Le pare-feu ufw n'autorise pas (à vérifier avec `sudo ufw status`) le port 443 en IPv6 : si `ufw status` ne liste pas `443 (v6)`, l'accès HTTPS en IPv6 est fermé (comportement actuel de l'hôte, sans lien avec Docker) ; les clients IPv6 retombent alors sur IPv4 si le DNS n'a pas d'AAAA : ne créer **aucun** enregistrement AAAA pour ces hôtes.
- Épinglage par digest (amélioration à décider) : `postgres:18-alpine`, `redis:8-alpine` et `nginx-unprivileged` utilisent des étiquettes mobiles ; pour des déploiements rigoureusement reproductibles, les remplacer par `image@sha256:<digest>` (`docker buildx imagetools inspect <image>`), au prix de mises à jour manuelles.
- Réseaux Docker : `172.17.0.0/16` (défaut) puis `172.18+` pour Compose ; la table de routage actuelle ne contient que la route par défaut : pas de collision.
- Groupe `docker` (P décide) : `sudo usermod -aG docker cabrel` (reconnexion nécessaire) donne un accès équivalent à root sur la machine. `cabrel` ayant déjà `sudo` sans mot de passe, le gain d'escalade est nul ; ne jamais l'accorder à un autre compte. Sans cela, préfixer par `sudo` (les scripts attendent un `docker` utilisable sans `sudo`).

## 3. Arborescence `/opt/brandself` (M)

```bash
sudo install -d -m 750 -o cabrel -g cabrel /opt/brandself /opt/brandself/etat /opt/brandself/docker
# Depuis le poste de développement (P ou M) :
scp -i ~/.ssh/id_ed25519_vps207 deploy/docker-compose.test.yml deploy/{deploy-test,sauvegarde-postgres,restaurer-postgres,verifier-test}.sh cabrel@207.180.201.184:/opt/brandself/
scp -i ~/.ssh/id_ed25519_vps207 deploy/docker/relais.conf cabrel@207.180.201.184:/opt/brandself/docker/
scp -i ~/.ssh/id_ed25519_vps207 deploy/env.production.example cabrel@207.180.201.184:/opt/brandself/env.production.example
# Sur le VPS :
chmod +x /opt/brandself/*.sh && install -m 600 /opt/brandself/env.production.example /opt/brandself/.env
ls -la /opt/brandself     # .env en -rw-------
```

## 4. Secrets du `.env` (P)

Sur le VPS, `nano /opt/brandself/.env`. Générer chaque secret séparément (`openssl rand -hex 32`), ne jamais les coller dans un chat ni un ticket :
- `POSTGRES_PASSWORD` (même valeur dans `DATABASE_URL`) ; `REDIS_PASSWORD` (même valeur dans `REDIS_URL`) ;
- `NUXT_BETTER_AUTH_SECRET`, `ESSAI_EMPREINTE_SECRET` (différents l'un de l'autre), `MEDIAS_CACHE_REFRESH_SECRET`.

**`ESSAI_EMPREINTE_SECRET` : ne jamais le changer ni le perdre.** Le copier immédiatement dans un gestionnaire de secrets hors du serveur (`docs/exploitation-admin.md` §13). Le `.env` est exigé en mode 600 par `deploy-test.sh`, qui refuse aussi toute valeur `CHANGER` restante.

Valeurs fixes : `NODE_ENV=production`, `NUXT_PUBLIC_SITE_URL=https://jesuis.komerce.store`, `ADMIN_HOST=admin-jesuis.komerce.store`.

Indexation : `nuxt-site-config` déduit l'environnement de `NODE_ENV` ; `production` rend le site indexable (`nuxt.config.ts` : `indexable` volontairement absent). `NUXT_PUBLIC_SITE_ENV=staging` (déjà dans le modèle) force `noindex` partout ; nginx ajoute en plus `X-Robots-Tag: noindex`. Sur l'ancien environnement `komerce.store`, le Basic Auth rend de toute façon le site inaccessible aux robots ; sur la préproduction `jesuis.pro` le site public n'a PLUS de mot de passe : seuls `NUXT_PUBLIC_SITE_ENV=staging` et l'en-tête nginx le gardent hors des moteurs, et les deux doivent être levés ensemble au lancement (§16).

Paiements : verrouillés par construction en production tant que `PRIX_STATUT = 'a_valider'` (`server/config/plans.ts`, `paiementVerrouille` dans `server/config/paiements.ts`) ou tant que la grille de prix n'est pas validée en base ; `PAIEMENT_EN_LIGNE=false`. Ne pas renseigner `KPAY_*` ni `MERCY_PAY_*` (une clé de test est refusée en production, un secret de webhook devient obligatoire).

## 5. E-mail : Resend (P)

L'apex `komerce.store` porte `v=spf1 -all` : ne pas l'utiliser pour l'envoi. Utiliser un **sous-domaine d'envoi** `mail.komerce.store` :
1. Resend > Domains > Add Domain > `mail.komerce.store` (région au choix).
2. Resend affiche les enregistrements exacts (DKIM `resend._domainkey.mail`, SPF et MX sur `send.mail`) : les créer chez OVH tels quels, sans toucher à l'apex. Ajouter aussi `_dmarc.mail` en `v=DMARC1; p=none;` si souhaité.
3. Attendre « Verified » dans Resend. Les enregistrements TXT/MX du sous-domaine `mail` n'entrent pas en conflit avec le joker A.
4. `.env` : `RESEND_API_KEY=<clé d'envoi limitée à ce domaine>`, `EMAIL_EXPEDITEUR="Brandself Test <noreply@mail.komerce.store>"`.

Sans domaine vérifié, la production refuse d'envoyer à d'autres adresses que celle du titulaire du compte Resend : aucune connexion possible pour les autres testeurs.

## 6. Images : publication (P puis CI)

1. GitHub > Actions > « Image » > Run workflow (branche choisie). Le workflow refuse de publier un commit sans exécution réussie de `ci.yml` (job `ci-verte`) et valide `site_url`/`admin_host`. Alternative : étiquette `v*`.
2. Récupérer le SHA court affiché dans le résumé du job. Vérification : onglet Packages du dépôt, deux images (`brandself` et `brandself-outils`) avec les étiquettes `<sha>` et `test`.
3. Visibilité : les paquets d'un dépôt privé sont privés. Soit les rendre publics (P décide : l'image ne contient aucun secret, mais le code), soit créer un jeton classique `read:packages` et, sur le VPS : `docker login ghcr.io -u <utilisateur>` (jeton saisi à l'invite ; il est stocké en base64 dans `~/.docker/config.json` : mode 600, jeton révocable et en lecture seule).

## 7. nginx et certificat Let's Encrypt (M)

Ordre contraint : `jesuis-komerce.conf.example` référence le certificat, donc l'amorçage HTTP vient d'abord. Aucun fichier existant n'est modifié ; le certificat de `chauvierdelor.com` n'est pas touché (`certonly` avec `--cert-name jesuis-komerce` crée une entrée distincte).

```bash
# 7.1 Amorçage : port 80 uniquement. Fichiers copiés au préalable vers /tmp du VPS (depuis le poste de développement) :
#   scp -i ~/.ssh/id_ed25519_vps207 deploy/nginx/jesuis-komerce*.example cabrel@207.180.201.184:/tmp/
cd /tmp
sudo mkdir -p /var/www/certbot-jesuis
sudo cp jesuis-komerce-http.conf.example /etc/nginx/sites-available/jesuis-komerce.conf
sudo ln -s /etc/nginx/sites-available/jesuis-komerce.conf /etc/nginx/sites-enabled/jesuis-komerce.conf
sudo nginx -t                      # OBLIGATOIRE : « syntax is ok » et « test is successful »
sudo systemctl reload nginx        # reload, jamais restart
# 7.2 Certificat (un seul, deux noms)
sudo certbot certonly --webroot -w /var/www/certbot-jesuis --cert-name jesuis-komerce -d jesuis.komerce.store -d admin-jesuis.komerce.store \
  --deploy-hook 'nginx -t && systemctl reload nginx'   # sans hook, nginx ne rechargerait jamais le certificat renouvelé
sudo certbot certificates          # jesuis-komerce listé ; le certificat chauvierdelor.com est inchangé
# 7.3 Mot de passe de l'environnement de test (P saisit à l'invite)
sudo apt-get install -y apache2-utils
sudo htpasswd -c /etc/nginx/htpasswd-jesuis-komerce <utilisateur>
sudo chown root:www-data /etc/nginx/htpasswd-jesuis-komerce && sudo chmod 640 /etc/nginx/htpasswd-jesuis-komerce
# 7.4 Configuration complète (toujours depuis /tmp, où sont les fichiers)
cd /tmp
sudo cp jesuis-komerce-proxy.conf.example /etc/nginx/jesuis-komerce-proxy.conf
sudo cp jesuis-komerce.conf.example /etc/nginx/sites-available/jesuis-komerce.conf
sudo nginx -t && sudo systemctl reload nginx
# 7.5 Renouvellement : le minuteur certbot existant renouvelle toutes les entrées (défi sur le port 80 du bloc ci-dessus).
sudo certbot renew --dry-run       # « Congratulations, all simulated renewals succeeded » ; le hook est enregistré dans /etc/letsencrypt/renewal/jesuis-komerce.conf (deploy_hook)
sudo grep -n deploy_hook /etc/letsencrypt/renewal/jesuis-komerce.conf
```

L'étape 7.4 se fait après le premier déploiement si l'on veut éviter une 502 : sans application, nginx répond 502 sur ces deux hôtes seulement (aucun effet sur les autres).

## 8. Premier déploiement (M)

```bash
cd /opt/brandself
# Registre des images (minuscules), une seule fois :
echo 'IMAGE=ghcr.io/<proprietaire>/brandself' > etat/image.env     # minuscules ; MÊME valeur que `IMAGE` du workflow
# Déploiement de l'étiquette publiée en §6 :
./deploy-test.sh <sha-court>
```

Le script : contrôle `.env` (600, sans `CHANGER`), tire les images, démarre PostgreSQL et Redis, sauvegarde (vide au premier déploiement), joue la migration (`migrate`, `service_completed_successfully`), démarre `app`, `worker`, `relais`, attend `/api/health` puis affiche `docker compose ps`. En cas d'échec il revient à l'étiquette précédente. `etat/image.env` ne reçoit la nouvelle étiquette (`IMAGE_TAG`) qu'**après** le constat de santé : il désigne toujours la dernière étiquette saine ; pendant le déploiement la candidate est passée par l'environnement. Vérifications manuelles :

```bash
docker compose -p brandself-test --env-file .env --env-file etat/image.env -f docker-compose.test.yml ps   # app « healthy », migrate « Exited (0) »
curl -s http://127.0.0.1:3001/api/health
TEST_BASIC_UTILISATEUR=<utilisateur> ./verifier-test.sh    # le mot de passe est demandé par l'environnement TEST_BASIC_MOT_DE_PASSE (ne pas l'écrire dans l'historique : le lire avec `read -rs`)
```

Test du relais (l'IP cliente et la santé passent par le loopback partagé) : redémarrer `app` seul doit se rétablir sans intervention.

```bash
docker restart brandself-test-app-1 && sleep 20 && curl -fsS http://127.0.0.1:3001/api/health   # 200 : l'espace réseau du relais est intact
# Après une panne de Nitro, le relais répond 502 et passe « unhealthy » (le healthcheck traverse le relais) :
docker inspect -f '{{.State.Health.Status}}' brandself-test-relais-1 brandself-test-app-1
```

## 9. Données et premier superadmin (M)

`pnpm db:seed` **ne doit pas** être lancé : `server/db/seed.ts` lève une erreur en production (`NODE_ENV=production`), de même `admin:demo` (refusé en production). Les données de test se créent par le studio, comme un vrai utilisateur.

Premier superadmin (aucune interface ne permet de le devenir : `docs/exploitation-admin.md` §2) :

```bash
cd /opt/brandself
docker compose -p brandself-test --env-file .env --env-file etat/image.env -f docker-compose.test.yml \
  run --rm --no-deps worker node node_modules/tsx/dist/cli.mjs scripts/admin-creer.ts <email>
# Vérification : la commande écrit « superadmin.creer » au journal ; ouvrir https://admin-jesuis.komerce.store/admin/connexion
# (Basic Auth, puis code reçu par e-mail : Resend doit être vérifié, §5). Créer un second superadmin de secours (§3 de l'autre document).
```

## 10. Tests de fumée (P)

1. `https://jesuis.komerce.store` : fenêtre de mot de passe, puis la page d'accueil (mobile compris).
2. Création d'un compte par code e-mail, onboarding, création d'une vitrine, téléversement d'une image (< 10 Mio ; au-delà : 413 attendu).
3. Vitrine publique `https://jesuis.komerce.store/<username>` après publication ; `robots.txt` en `Disallow`.
4. Réservation si un agenda est configuré ; e-mail de confirmation reçu.
5. Administration : connexion superadmin, vue d'ensemble, santé des files (le worker tourne).
6. `./verifier-test.sh` complet (avec identifiants) : tout « OK ».

## 11. Sauvegardes, mise à jour, retour arrière, supervision

Sauvegardes (cron de `cabrel`, `crontab -e`) : base chaque nuit, rétention 14 jours, chiffrement optionnel.

```bash
# Chiffrement (recommandé) : phrase de passe dans un fichier 600, et la copier AUSSI hors du serveur.
openssl rand -hex 32 > /opt/brandself/etat/sauvegarde.pass && chmod 600 /opt/brandself/etat/sauvegarde.pass
# Crontab (heure serveur). Le script prend lui-même un `flock` (etat/sauvegarde.lock), partagé avec deploy-test.sh et restaurer-postgres.sh :
30 3 * * * SAUVEGARDE_PASSPHRASE_FICHIER=/opt/brandself/etat/sauvegarde.pass /opt/brandself/sauvegarde-postgres.sh >> /opt/brandself/etat/sauvegarde.log 2>&1
# Vérification : le lendemain, ls -l /opt/brandself/sauvegardes (mode -rw-------, taille non nulle) ; l'administration affiche la dernière sauvegarde.
# Médias (volume `medias`) : même traitement que la base (chiffrés, mode 600, rotation 14 jours) ; à ajouter si les images de test ont de la valeur.
# Crontab : 45 3 * * * ( umask 077; docker run --rm -v brandself-test_medias:/d:ro alpine tar czf - -C /d . | gpg --batch --yes --pinentry-mode loopback --passphrase-file /opt/brandself/etat/sauvegarde.pass --symmetric --cipher-algo AES256 -o /opt/brandself/sauvegardes/medias-$(date -u +\%Y\%m\%d).tgz.gpg ) && find /opt/brandself/sauvegardes -maxdepth 1 -name 'medias-*.tgz.gpg' -mtime +14 -delete
```

Pour restaurer l'archive des médias : `gpg -d medias-<date>.tgz.gpg | docker run --rm -i -v brandself-test_medias:/d alpine tar xzf - -C /d`.

Une copie **hors du serveur** (rsync/rclone vers un autre hôte) reste à mettre en place : un seul disque n'est pas une sauvegarde. La restauration doit être essayée au moins une fois : `./restaurer-postgres.sh /opt/brandself/sauvegardes/<fichier>`. Elle restaure dans une base neuve `<base>_restauration` (une erreur ne touche rien d'autre), puis échange les noms (l'ancienne base est conservée sous `<base>_avant_<horodatage>`), après confirmation par saisie du nom de la base et de l'étiquette d'image relancée (`up -d` rejoue `migrate`), et après une sauvegarde de sécurité automatique.

Mise à jour : publier une nouvelle image (§6), puis `./deploy-test.sh <nouveau-sha>` (sauvegarde, pull, migration, démarrage, santé, retour arrière automatique). Migrations Drizzle : avant la mise à jour, lire les nouveaux fichiers de `server/db/migrations` ; une migration destructive ne se rattrape que par la restauration.

Retour arrière manuel : `./deploy-test.sh <ancien-sha>` (les étiquettes précédentes restent dans GHCR). Si la dernière migration a modifié le schéma de façon incompatible avec l'ancien code : `./restaurer-postgres.sh <sauvegarde-d-avant-le-déploiement>` (la sauvegarde pré-migration est dans `/opt/brandself/sauvegardes`). Une restauration ne rejoue pas les migrations d'une étiquette plus ancienne que le schéma : vérifier l'étiquette affichée par le script.

Supervision minimale :
- `docker compose ... ps` et `docker logs --tail 100 brandself-test-app-1` ; les conteneurs redémarrent seuls (`unless-stopped`) et Docker démarre au boot (`systemctl is-enabled docker`) ;
- une sonde externe gratuite (UptimeRobot ou équivalent) sur `https://jesuis.komerce.store/api/health` (sans mot de passe) ;
- `df -h /` et `docker system df` de temps en temps ; `docker image prune -f` (images non utilisées seulement) après une mise à jour ;
- l'administration (état des files, alertes d'échecs, dernière sauvegarde).

## 12. Ce qui ne fonctionnera pas en test

- **SMS / connexion par téléphone** : aucun fournisseur SMS n'est configurable dans `shared/env.ts` ; indisponible.
- **Google** : exige un client OAuth et l'URI de redirection `https://jesuis.komerce.store/api/auth/callback/google` déclarée chez Google ; sans cela, laisser `GOOGLE_*` absents. Avec le Basic Auth, le retour de Google fonctionne dans un navigateur ayant déjà saisi le mot de passe.
- **Paiements en ligne** : verrouillés (§4) ; seul le règlement sur place est proposé. `/api/webhooks/` reste derrière Basic (aucun fournisseur ne peut appeler) : à exempter, avec limite de débit, le jour où un paiement de test sera ouvert (location commentée dans `jesuis-komerce.conf.example`).
- **Éviction du cache des médias** : pas de cache nginx en test ; la tâche de rafraîchissement (`rafraichir-cache-medias`) tente le site, reçoit 401 (Basic) et l'ignore sans erreur. Les scripts `verifier-cache*.sh` ne s'appliquent pas.
- **MCP / OAuth** : désactivé (`MCP_ACTIF=false`) ; Basic occupe l'en-tête `Authorization`.
- **E-mails** : seulement si Resend est vérifié (§5).

## 13. CD Holding : pourquoi il n'est pas affecté

| Point | Pourquoi aucun effet |
| --- | --- |
| Ports | Nous utilisons `127.0.0.1:3001` ; CD Holding garde `127.0.0.1:3000`. Aucun port publié sur `0.0.0.0`. 5432 hôte : on n'y touche pas, PostgreSQL de Docker est interne. |
| nginx | Fichier nouveau `sites-enabled/jesuis-komerce.conf` à `server_name` exacts ; aucune directive globale (pas de `conf.d`, `map_hash_bucket_size`, `proxy_cache_path`) ; `cd-holding.conf` et `00-http.conf` inchangés ; `nginx -t` avant `reload`, jamais `restart`. Pas de `ipv6only` ni de `reuseport` (déjà posés par CD Holding). `http2 on;` et `listen 443 quic;` par bloc `server`, UDP 443 ouvert dans ufw, en-tête Alt-Svc. |
| Certificats | `certbot certonly --cert-name jesuis-komerce` crée une entrée séparée ; le renouvellement de `chauvierdelor.com` est inchangé. |
| PostgreSQL hôte | Non utilisé : base du test dans un conteneur dédié. |
| Réseau/pare-feu | Docker ajoute ses chaînes, ne modifie pas `INPUT` ; ufw 22/80/443 identique. |
| Ressources | Plafonds mémoire (~3,6 Go cumulés sur 11 Go, 1,5 Go déjà utilisés), CPU limités (2 + 1 cœurs sur 6). |
| Build | Hors VPS (CI). |

## 14. Checklist sécurité

- [ ] `.env` en 600, hors dépôt ; `ESSAI_EMPREINTE_SECRET` sauvegardé hors serveur ; aucun secret dans l'historique shell.
- [ ] `ss -ltn` : 6379 absent ; 5432 uniquement sur loopback ; 3001 sur 127.0.0.1 (`verifier-test.sh`).
- [ ] ufw inchangé (22/80/443) ; aucun port publié sans `127.0.0.1:` dans le Compose.
- [ ] Basic Auth actif (mot de passe fort) ; `htpasswd` en 640 `root:www-data`.
- [ ] HTTPS forcé, HSTS sans `includeSubDomains`, `nginx -t` avant chaque reload.
- [ ] fail2ban (sshd) actif : `sudo fail2ban-client status sshd` ; **à faire** : activer la jail `nginx-http-auth` (échecs Basic) pour ces deux hôtes, dans un NOUVEAU fichier `/etc/fail2ban/jail.d/jesuis-komerce.local` limité à leurs journaux (`logpath = /var/log/nginx/jesuis.komerce.store.error.log /var/log/nginx/admin-jesuis.komerce.store.error.log`), sans toucher aux jails existantes ; `fail2ban-client reload` puis `fail2ban-client status nginx-http-auth`.
- [ ] Sauvegarde nocturne chiffrée testée par une restauration ; copie hors serveur.
- [ ] Mises à jour : `apt` (dont Docker) ; images `postgres:18-alpine` / `redis:8-alpine` à rafraîchir de temps en temps (`pull` puis `up -d`, sauvegarde avant) ; image applicative reconstruite par la CI.
- [ ] `docker version` : Engine >= 28 ; `sudo ufw status` : 443 (v6) non autorisé, aucun AAAA créé.
- [ ] Jeton GHCR en lecture seule (ou paquet public).

## 15. Estimation

Propriétaire : DNS 10 min, Resend 20 min (+ propagation), `.env` 15 min, mot de passe nginx 2 min. Assistant : Docker 10 min, nginx + certificat 15 min, premier déploiement 15 min (hors build CI, environ 10 à 20 min), superadmin et fumée 20 min. Total : environ 2 h de travail, 3 h avec les attentes de propagation DNS et de vérification Resend.

## 16. Bascule noindex -> indexable (lancement)

État actuel (préproduction `https://jesuis.pro`) : non indexable, par DEUX mécanismes indépendants qu'il faut lever ensemble : (1) l'application (`NUXT_PUBLIC_SITE_ENV=staging` : meta `noindex`, `robots.txt` en `Disallow: /`) ; (2) nginx, bloc `server` du SITE de `deploy/nginx/jesuis-pro.conf.example` (ceinture et bretelles). L'hôte admin garde son propre en-tête, **à ne jamais retirer**. Le test `tests/unit/deploy-noindex-coherence.test.ts` verrouille la ligne à retirer ci-dessous.

Prérequis (une fois, avant le lancement, pour mesurer les robots dès le premier jour) : le journal `jesuis_pro` enregistre maintenant l'agent utilisateur. Réinstaller le fichier d'exemple tel quel : `sudo cp deploy/nginx/jesuis-pro.conf.example /etc/nginx/sites-available/jesuis-pro.conf && sudo nginx -t && sudo systemctl reload nginx` (si le fichier installé a été retouché à la main, reporter seulement la ligne `log_format`). Les lignes déjà écrites n'ont pas d'agent utilisateur.

**(a) nginx : retirer l'en-tête du site (PAS celui de l'administration)**

Dans `/etc/nginx/sites-available/jesuis-pro.conf`, bloc `server` de `server_name jesuis.pro;` (le premier `add_header X-Robots-Tag` du fichier, juste avant `gzip on;`), supprimer la ligne et son commentaire :

```nginx
  add_header X-Robots-Tag "noindex, nofollow" always;
```

La ligne identique du bloc `admin.jesuis.pro` reste en place.

```bash
sudo nginx -t && sudo systemctl reload nginx          # « syntax is ok » puis reload (jamais restart)
curl -sSI https://jesuis.pro/ | grep -i '^x-robots-tag'   # le site peut encore afficher le noindex de l'APPLICATION (étape b) ; celui de nginx ne doit plus s'ajouter
curl -sSI https://admin.jesuis.pro/admin | grep -i '^x-robots-tag'   # noindex, nofollow : intact
```

Retirer l'en-tête nginx en premier est sans risque : tant que l'application est en `staging`, meta et `robots.txt` empêchent l'indexation. La fenêtre « indexable » ne s'ouvre qu'à l'étape (b).

**(b) Application : `NUXT_PUBLIC_SITE_ENV=production`**

```bash
cd /opt/brandself
nano .env      # NUXT_PUBLIC_SITE_ENV=production (ou supprimer la ligne : `nuxt-site-config` déduit alors l'environnement de NODE_ENV=production)
chmod 600 .env && ls -l .env    # -rw-------
./deploy-test.sh <étiquette> --oui    # <étiquette> = IMAGE_TAG actuel (etat/image.env) ; le script relit le .env et recrée app/relais
# Si Compose ne recrée pas les conteneurs (aucun changement détecté) :
#   docker compose -p brandself-test --env-file .env --env-file etat/image.env -f docker-compose.test.yml up -d --force-recreate relais app
curl -s https://jesuis.pro/robots.txt     # plus de « Disallow: / » pour « * » ; ligne « Sitemap: https://jesuis.pro/sitemap_index.xml »
```

**(c) Vérification (depuis n'importe quel poste, lecture seule)**

```bash
deploy/verifier-lancement.sh https://jesuis.pro --attendu indexable --vitrine /<nom> --admin https://admin.jesuis.pro
# Une ligne OK/ECHEC par contrôle ; code de sortie non nul au moindre ECHEC. <nom> = une vitrine PUBLIÉE (une vitrine non publiée renvoie 404).
# Les pages /studio, /connexion, /onboarding, /desabonnement, /mcp et /api/auth/ restent noindex dans les deux états ; l'administration répond 401.
# Avant la bascule, `--attendu noindex` doit passer (état de préproduction) : cela prouve que le script distingue les deux états.
```

Ne passer à (d) que si le script se termine sans ECHEC.

**(d) Moteurs de recherche**

1. Google Search Console : propriété de type « domaine » `jesuis.pro` (vérification DNS TXT) ; Sitemaps > ajouter `sitemap_index.xml` ; outil d'inspection d'URL sur `/`, `/tarifs` et une vitrine, puis « Demander l'indexation ».
2. Bing Webmaster Tools : ajouter le site (importation depuis Search Console possible), Sitemaps > `https://jesuis.pro/sitemap_index.xml`.
3. Mesurer avec Search Console (impressions, clics, pages) ; ne rien affirmer sur un classement sans export.

**Robots d'IA** : ils suivent la politique « recherche seulement » déjà validée par le propriétaire (`ROBOTS_IA_POLITIQUE_DEFAUT = 'recherche_seulement'`, `shared/seo.ts`) : les robots d'entraînement (`ROBOTS_IA_ENTRAINEMENT` : GPTBot, ClaudeBot, CCBot, Google-Extended, Applebot-Extended, meta-externalagent, Bytespider, cohere-training-data-crawler) sont refusés dans `robots.txt`, les robots de recherche et d'assistance (`ROBOTS_IA_RECHERCHE` : OAI-SearchBot, ChatGPT-User, PerplexityBot, Perplexity-User, Claude-SearchBot, Claude-User, DuckAssistBot, MistralAI-User) restent autorisés. Le fichier `shared/seo.ts` fait foi si la liste a évolué. Rien à changer dans nginx pour cela.

**Mesurer les visites des robots** : le journal `/var/log/nginx/jesuis.pro.access.log` contient l'agent utilisateur entre guillemets (avant `rt=`). Comptage par robot (agent en minuscules, lignes d'avant la mise à jour du format sans agent ignorées) :

```bash
sudo awk -F'"' -v robots='gptbot|oai-searchbot|chatgpt-user|claudebot|claude-searchbot|claude-user|perplexitybot|perplexity-user|duckassistbot|mistralai-user|googlebot|bingbot|applebot|ccbot|bytespider' '
  { ua = tolower($4) }
  match(ua, robots) { n[substr(ua, RSTART, RLENGTH)]++ }
  END { for (k in n) print n[k], k }' /var/log/nginx/jesuis.pro.access.log | sort -rn
# Fichiers tournés : zcat -f /var/log/nginx/jesuis.pro.access.log* | awk ... (même programme, entrée standard)
# Pages lues par un robot donné (ici OAI-SearchBot ; $2 = « METHODE /chemin HTTP/x ») :
sudo awk -F'"' 'tolower($4) ~ /oai-searchbot/ { split($2, r, " "); print r[2] }' /var/log/nginx/jesuis.pro.access.log | sort | uniq -c | sort -rn | head
```

Limites : l'agent utilisateur est déclaratif (n'importe quel client peut se faire passer pour un robot) ; un refus par `robots.txt` n'est pas une barrière technique. Les chiffres obtenus sont ceux du journal, pas une estimation. Donnée personnelle : l'agent utilisateur seul est journalisé, jamais de cookie ni d'en-tête Authorization (`deploy/nginx/jesuis-pro.conf.example`).

**(e) Retour arrière (revenir en non indexable)**

1. Remettre la ligne `  add_header X-Robots-Tag "noindex, nofollow" always;` dans le bloc `server` du site ; `sudo nginx -t && sudo systemctl reload nginx`.
2. `.env` : `NUXT_PUBLIC_SITE_ENV=staging`, puis `./deploy-test.sh <étiquette> --oui`.
3. `deploy/verifier-lancement.sh https://jesuis.pro --attendu noindex --admin https://admin.jesuis.pro` doit passer.
4. Les URL déjà indexées ne disparaissent pas immédiatement : `Disallow: /` empêche Google de relire la page et donc de voir le `noindex`. Les retirer par l'outil « Suppressions » de Search Console (temporaire, 6 mois), ou, si on préfère laisser Google constater le `noindex`, servir quelques jours un `robots.txt` sans `Disallow` avec les pages en `noindex` (c'est une décision du propriétaire : non automatisée).

## 17. Cache nginx des fichiers statiques et des images

**Pourquoi** (mesures du journal nginx en production, 2026-12-21 ; `rt` ≈ `urt`, donc le temps est passé dans Node et non sur le réseau) : images à la volée `/_ipx/*` 1,47 s en moyenne (p95 5,95 s, max 9,4 s : redimensionnement sharp dans le processus Node), fichiers `/_nuxt/*` 0,35 s (p95 1,12 s) alors qu'ils sont statiques, pages 0,37 s. Le public est au Cameroun (ping ~470 ms) : chaque aller-retour inutile vers Node coûte cher. nginx sert désormais ces fichiers depuis son cache (premier appel vers Node, ensuite quelques millisecondes).

**Périmètre : liste fermée.** Seuls sont mis en cache, pour les réponses **200 seulement** : `/_nuxt/` (sauf `/_nuxt/builds/`, dont `latest.json` n'est pas empreinté et sert à détecter une nouvelle version), `/_ipx/`, `/brand/`, `/landing/` et `/medias/<uuid>/<fichier>`. **Jamais** : pages HTML, `/api/`, `/studio`, `/admin`, `/mcp`, `/connexion`, `/onboarding`, ni l'hôte `admin.jesuis.pro`. Une requête avec `Authorization` ne lit ni n'écrit le cache (`X-Cache-Status: BYPASS`). Pour ces seuls préfixes, nginx n'envoie à l'application ni cookie ni `Authorization` (la réponse ne peut donc pas dépendre d'une session) et retire tout `Set-Cookie` de la réponse. Écart assumé avec une règle « contourner si cookie » : ces fichiers sont publics, et contourner le cache pour tout visiteur connecté le priverait du gain ; la garantie est que le cookie n'arrive jamais à l'application.

| Préfixe | Durée dans nginx (200) | Navigateur (`Cache-Control`) | Pourquoi |
| --- | --- | --- | --- |
| `/_nuxt/` | 30 j | celui de l'application, inchangé (`public, max-age=31536000, immutable`) | noms empreintés, contenu immuable ; les entrées inutilisées 7 j sont purgées (`inactive`) |
| `/_ipx/` | 7 j | `public, max-age=86400, stale-while-revalidate=604800` | résultat déterministe d'après l'URL ; sources non empreintées (`/landing/`) donc 7 j et non 30 j, jamais `immutable` ; remplace le `max-age=60` d'IPX |
| `/brand/`, `/landing/` | 1 j | idem `/_ipx/` | noms fixes, non empreintés |
| `/medias/<uuid>/<fichier>` | **10 min** ; 404 : 10 s | celui de l'application, inchangé | un utilisateur peut supprimer une photo, un compte peut être suspendu : durée courte, voir « Risques » |

Réglages communs : `proxy_cache_lock on` (une seule requête identique va vers Node), `proxy_cache_use_stale error timeout updating http_500 http_502 http_503` (`error timeout updating` seulement pour `/medias/`) et `proxy_cache_background_update on` (sauf `/medias/` : une image périmée n'est jamais resservie « en passant »), clé = `hôte + chemin` (+ codage `br`/`gzip`/aucun pour `/_nuxt/`, `/brand/`, `/landing/`), **sans cookie ni paramètres d'URL**, méthodes GET et HEAD. Zone `jesuis_pro_statique` (fichiers du site) : `/var/cache/nginx/jesuis-pro`, `keys_zone` 20 Mo, `max_size` 1 Go, `inactive` 7 j, `use_temp_path=off`. Zone **distincte** `jesuis_pro_medias` (`/medias/` seulement) : `/var/cache/nginx/jesuis-pro-medias`, 10 Mo, `max_size` 512 Mo, `inactive` 2 h : n'importe quel client peut inventer des identifiants (chaque 404 est gardé jusqu'à `inactive`) ; ce remplissage n'évince ainsi jamais `/_nuxt/` ni `/_ipx/`, et une image supprimée ou masquée jamais redemandée quitte le disque après 2 h. L'expression régulière de `/medias/` est sensible à la casse (identifiants en minuscules).

Le journal `jesuis_pro` porte maintenant `cs=<état du cache>` **après** `urt=` : les commandes `awk -F'"'` du §16 (agent = `$4`) ne changent pas. Les anciennes lignes n'ont pas ce champ.

### 17.1 Prérequis (M)

```bash
# Utilisateur réel des processus nginx (dépôt nginx.org : `nginx` ; paquet Ubuntu : `www-data`) :
grep -E '^\s*user\s' /etc/nginx/nginx.conf            # attendu : « user nginx; »
ps -o user= -C nginx | sort -u                         # « nginx » et « root » (le maître)
# Espace disque : max_size = 1 Go.
df -h /var/cache                                       # au moins 2 Go libres recommandés
# Dossier de cache, propriété de l'utilisateur ci-dessus (remplacer `nginx` si la commande du dessus répond autre chose) :
sudo install -d -o nginx -g nginx -m 0700 /var/cache/nginx/jesuis-pro /var/cache/nginx/jesuis-pro-medias
ls -ld /var/cache/nginx/jesuis-pro /var/cache/nginx/jesuis-pro-medias   # drwx------ nginx nginx (les deux)
# Secret de rafraîchissement du cache des médias (même valeur que MEDIAS_CACHE_REFRESH_SECRET du .env de l'application, §4).
# Fichier hors dépôt ; si /etc/nginx/brandself-medias-secret.conf existe déjà, ne rien refaire.
sudo test -f /etc/nginx/brandself-medias-secret.conf && echo "présent" || {
  sudo cp deploy/nginx/brandself-medias-secret.conf.exemple /etc/nginx/brandself-medias-secret.conf
  sudo chown root:root /etc/nginx/brandself-medias-secret.conf && sudo chmod 640 /etc/nginx/brandself-medias-secret.conf
  echo "à ÉDITER : sudoedit /etc/nginx/brandself-medias-secret.conf (remplacer CHANGER-MOI, sans jamais afficher le secret)"
}
sudo grep -c 'CHANGER-MOI' /etc/nginx/brandself-medias-secret.conf   # attendu : 0
```

### 17.2 Installation (M)

Le site réel (`/etc/nginx/sites-available/jesuis-pro.conf`) peut différer de l'exemple du dépôt (par exemple la ligne `X-Robots-Tag noindex` retirée au lancement) : **ne pas le remplacer** par l'exemple, y reporter seulement les deux ajouts (l'`include` en tête, le bloc « Cache nginx » du site) et le champ `cs=` du journal.

```bash
# 1) Les deux fichiers du cache, hors conf.d/ et sites-enabled/ (jamais inclus automatiquement) :
sudo cp deploy/nginx/brandself-cache-statique.conf          /etc/nginx/brandself-cache-statique.conf
sudo cp deploy/nginx/brandself-cache-statique-location.conf /etc/nginx/brandself-cache-statique-location.conf
# 2) Sauvegarde du site avant modification (sert au retour arrière) :
sudo cp -a /etc/nginx/sites-available/jesuis-pro.conf /etc/nginx/sites-available/jesuis-pro.conf.avant-cache
# 3) Reporter dans le site : l'`include /etc/nginx/brandself-cache-statique.conf;` (contexte http, avant les `server`), le bloc
#    « Cache nginx » (de `/_nuxt/builds/` à `/medias/`, juste avant `location / {` du bloc jesuis.pro) et `cs=$upstream_cache_status`
#    en fin de `log_format`. Comparer ensuite à l'exemple du dépôt :
sudo diff <(sed 's/[[:space:]]*$//' deploy/nginx/jesuis-pro.conf.example) <(sudo sed 's/[[:space:]]*$//' /etc/nginx/sites-available/jesuis-pro.conf)
# 3 bis) Garde-fou : le secret des médias ne doit JAMAIS être la valeur d'exemple (n'importe qui pourrait alors forcer le contournement du cache).
if sudo grep -q 'CHANGER-MOI' /etc/nginx/brandself-medias-secret.conf; then echo "ARRÊT : secret d'exemple (CHANGER-MOI) : voir §17.1"; false; fi
# 3 ter) Si le site réel pose `add_header X-Robots-Tag "noindex, nofollow" always;` au niveau `server` (préproduction), les location du cache
#    ne l'héritent pas (elles déclarent leurs propres add_header) : ajouter la MÊME ligne dans brandself-cache-statique-location.conf installé,
#    sinon les images et fichiers statiques n'auraient plus le noindex. Au lancement (ligne retirée du site), ne rien ajouter.
# 4) Syntaxe PUIS rechargement (jamais restart) :
sudo nginx -t && sudo systemctl reload nginx
# Vérification : « syntax is ok » / « test is successful », puis :
systemctl is-active nginx                                  # active
ls /var/cache/nginx/jesuis-pro /var/cache/nginx/jesuis-pro-medias   # se remplissent au fil des requêtes
```

Si `nginx -t` répond `"map_hash_bucket_size" directive is duplicate`, cette directive existe déjà dans la configuration : retirer sa ligne de `brandself-cache-statique.conf` (en gardant une valeur >= 128 là où elle existe). Si `nginx -t` ne trouve pas `/etc/nginx/brandself-medias-secret.conf`, retourner au §17.1 (échec voulu : sans lui, `/medias/` référencerait une variable inconnue). Le fichier `brandself-cache.conf` (microcache HTML, non actif) ne doit pas être installé en même temps.

### 17.3 Vérification (M)

```bash
# --- Image à la volée : MISS puis HIT (le premier appel passe par Node, le second sort du cache) ---
U='https://jesuis.pro/_ipx/f_webp&s_1000x1049/landing/med.jpg'
for i in 1 2; do curl -sI "$U" | grep -iE '^(HTTP|x-cache-status|cache-control)'; done
# attendu : 1er appel « x-cache-status: MISS », 2e « x-cache-status: HIT » ; cache-control: public, max-age=86400, stale-while-revalidate=604800
curl -s -o /dev/null -w 'temps %{time_total}s\n' "$U"       # quelques ms de traitement serveur (le reste est le réseau)

# --- Fichier du build : MISS puis HIT, Cache-Control de l'application conservé ---
F="$(curl -s https://jesuis.pro/ | grep -oE '/_nuxt/[^"]+\.js' | head -1)"; echo "$F"
for i in 1 2; do curl -sI -H 'Accept-Encoding: br' "https://jesuis.pro$F" | grep -iE '^(HTTP|x-cache-status|cache-control|content-encoding)'; done
# attendu : MISS puis HIT ; cache-control: public, max-age=31536000, immutable ; content-encoding: br

# --- Ce qui ne doit JAMAIS être en cache : aucune ligne x-cache-status (pages HTML, API, manifeste de version) ---
for P in /api/health /_nuxt/builds/latest.json /connexion /studio; do   # (/ et /tarifs : microcache de 10 s, §18)
  echo "== $P : $(curl -sI "https://jesuis.pro$P" | grep -ic '^x-cache-status')"; done        # attendu : 0 pour chacun
curl -sI https://jesuis.pro/api/health | grep -iE '^(HTTP|x-cache-status)'                    # pas de HIT

# --- Authorization : jamais servie depuis le cache, jamais enregistrée ---
curl -sI -H 'Authorization: Bearer essai' "$U" | grep -i '^x-cache-status'                    # attendu : BYPASS
# --- Cookie de session : le fichier est public et le cookie n'est JAMAIS transmis à l'application ; la réponse est la même, sans Set-Cookie ---
curl -sI -H 'Cookie: better-auth.session_token=essai' "$U" | grep -iE '^(x-cache-status|set-cookie)'   # HIT attendu, aucun set-cookie

# --- Image publique d'une vitrine : MISS puis HIT, 404 jamais figé ---
M="$(curl -s https://jesuis.pro/<nom-vitrine-publiée> | grep -oE '/medias/[0-9a-f-]{36}/[a-z0-9._-]+' | head -1)"; echo "$M"
for i in 1 2; do curl -sI "https://jesuis.pro$M" | grep -iE '^(HTTP|x-cache-status|cache-control)'; done   # MISS puis HIT ; immutable (application)
curl -sI https://jesuis.pro/medias/00000000-0000-0000-0000-000000000000/400.webp | grep -iE '^(HTTP|cache-control)'   # 404, no-store
# Éviction d'un compte masqué : deploy/verifier-cache-medias.sh (secret lu hors ligne de commande) avec un compte de test.

# --- Taux de réussite et durées, depuis le journal (champ cs=) ---
sudo awk '{ for (i = 1; i <= NF; i++) if ($i ~ /^cs=/) n[$i]++ } END { for (k in n) print n[k], k }' /var/log/nginx/jesuis.pro.access.log | sort -rn
sudo grep -E ' /_ipx/' /var/log/nginx/jesuis.pro.access.log | grep 'cs=HIT' | awk '{ for (i = 1; i <= NF; i++) if ($i ~ /^rt=/) { sub("rt=", "", $i); s += $i; k++ } } END { if (k) print k, "HIT, rt moyen", s / k }'
# Comparer au rt moyen de /_ipx/ AVANT l'installation (1,47 s) : ne rien affirmer sans ces chiffres.
```

### 17.4 Retour arrière (M)

Sans perte de données (le cache ne contient que des copies) et sans coupure : un `reload`.

```bash
# 1) Revenir au site d'avant (ou retirer à la main l'`include /etc/nginx/brandself-cache-statique.conf;` ET le bloc « Cache nginx » des location) :
sudo cp -a /etc/nginx/sites-available/jesuis-pro.conf.avant-cache /etc/nginx/sites-available/jesuis-pro.conf
# 2) Syntaxe PUIS rechargement (jamais restart) :
sudo nginx -t && sudo systemctl reload nginx
# Vérification : plus aucun x-cache-status (curl du §17.3) ; le site répond comme avant.
# 3) Vider le cache (facultatif, libère l'espace). Vérifier d'abord le chemin réel, puis supprimer le CONTENU (le dossier reste, avec son propriétaire) :
sudo grep -rn 'proxy_cache_path' /etc/nginx/        # si l'include est retiré, les chemins restent ces dossiers : /var/cache/nginx/jesuis-pro et jesuis-pro-medias
sudo find /var/cache/nginx/jesuis-pro /var/cache/nginx/jesuis-pro-medias -mindepth 1 -delete
# `rm -rf /var/cache/nginx/jesuis-pro*` (dossiers compris) n'est sûr QUE si l'include est déjà retiré et nginx rechargé : sinon nginx perd son dossier de cache.
```

**Vider le cache sans retour arrière** (après avoir remplacé une image de `/landing/` ou de `/brand/` : le cache de `/_ipx/` garde l'ancienne jusqu'à 7 jours) : `sudo find /var/cache/nginx/jesuis-pro -mindepth 1 -delete` suffit (le dossier `jesuis-pro-medias` n'a pas à être vidé pour cela), nginx le traite comme un cache vide (les premières requêtes repassent par Node). Il n'existe pas de purge par URL dans nginx libre.

### 17.5 Risques et garde-fous

- **Photo supprimée par un utilisateur** : `/medias/` ne vide pas le cache à la suppression (le job `rafraichir-cache-medias` ne couvre que la suspension, la réactivation et le blocage d'une vitrine). Une photo supprimée peut donc rester servie **au plus 10 min** (puis nginx redemande à Node, qui répond 404). Le navigateur d'un visiteur qui l'a déjà chargée la garde bien plus longtemps : l'application répond `immutable` d'un an (`server/utils/media-response.ts`, choix de l'application, hors périmètre de ce fichier). Si une suppression doit être immédiate, il faut que l'application demande le rafraîchissement (même mécanisme que la suspension). Jugement (revue) : ce sont des photos publiées volontairement, à identifiant non devinable, et la fenêtre propre à nginx est bornée (10 min, choix validé au lancement) ; elle reste très inférieure à celle du navigateur (1 an, `immutable`) et des moteurs de recherche d'images. Acceptable pour le lancement, mais **à traiter** avant de promettre un effacement immédiat : (1) à la suppression d'une photo ou au dépublication d'une vitrine par son titulaire, enfiler le même job de rafraîchissement avec les chemins des variantes (le job actuel relit les médias du compte en base : une photo supprimée n'y figure plus) ; ou (2) ramener `proxy_cache_valid 200` de `/medias/` de 1 h à 10 min (le gain principal du cache porte sur `/_ipx/` et `/_nuxt/`).
- **Compte suspendu / vitrine bloquée** : le job redemande chaque image avec l'en-tête secret ; nginx contourne la lecture, l'application répond 404 `no-store`, et nginx enregistre ce 404 (10 s) à la place de l'ancien 200. `deploy/verifier-cache-medias.sh` le prouve. Le secret n'est jamais transmis à l'application ni journalisé.
- **Image de `/landing/` remplacée sous le même nom** : visible au plus 24 h côté navigateur ; `/_ipx/` (dérivés redimensionnés) jusqu'à 7 j : vider le cache (§17.4). Si NuxtImg lit un jour des `/medias/`, revoir la durée de `/_ipx/` (une suppression y serait servie 7 j).
- **Espace disque** : plafond dur `max_size=1g` (les entrées les moins utilisées sont évincées) ; surveiller `du -sh /var/cache/nginx/jesuis-pro` et `df -h /var/cache`. Un attaquant peut remplir la zone des fichiers avec des tailles d'image variées, sans dépasser 1 Go, mais en évinçant des entrées utiles : effet = retour au comportement d'avant (Node), pas une panne. Les identifiants de médias inventés (404 gardés 10 s de validité) ne remplissent que la zone `jesuis_pro_medias` (512 Mo, `inactive` 2 h).
- **Nom de vitrine = préfixe en cache** : un utilisateur dont le nom serait `brand` ou `landing` verrait ses sous-pages HTML (`/brand/services`) figées comme des fichiers statiques : ces noms sont réservés (`shared/reserved.ts`). Avant l'installation, vérifier qu'aucune vitrine existante ne porte ce nom : `SELECT username FROM vitrines WHERE username IN ('brand', 'landing');` (attendu : 0 ligne).
- **Dossier de cache absent ou mal possédé** : `nginx -t` peut passer et les requêtes échouer (erreurs `open() ... failed` dans `/var/log/nginx/jesuis.pro.error.log`) : revérifier §17.1.
- **Panne de Node** : les fichiers déjà en cache restent servis (`error timeout`, `http_500/502/503` sauf `/medias/`) ; les pages HTML non (elles ne sont pas en cache).
- **Syntaxe** : les fichiers du dépôt ont été relus et testés par `tests/unit/deploy-cache-statique.test.ts`, mais aucun `nginx -t` n'a été exécuté avant ce document : le premier `nginx -t` du VPS (§17.2) fait foi.

## 18. Microcache nginx de l'accueil, des tarifs et d'Explorer (10 s)

**Pourquoi** : `/` et `/tarifs` sont rendus côté serveur par Node : 1 à 1,6 s de réponse mesurées depuis le public (0,2 à 0,4 s en local sur le VPS ; le reste est le réseau et la file d'attente de Node). Le contenu est identique pour tous les visiteurs anonymes : nginx en garde une copie 10 secondes.

**Périmètre : trois adresses EXACTES** (`location = /`, `location = /tarifs` et `location = /explorer`, l'accueil d'Explorer ; GET et HEAD). Les pages de catégorie et de lieu d'Explorer, la recherche et toute adresse avec paramètres ne passent PAS par ce cache. Jamais `/studio`, `/connexion`, `/onboarding`, `/api`, `/admin`, `/mcp`, `/tarifs/` (redirigé par l'application), ni les pages de vitrine `/<username>` (restent dans `location /`, sans cache).

| Règle | Réglage | Effet |
| --- | --- | --- |
| Cookie quelconque dans la requête | `proxy_cache_bypass` ET `proxy_no_cache` sur `$http_cookie` non vide (`$mc_cookie`) | pas de lecture, pas d'écriture : un visiteur connecté (ou avec un cookie de préférence ou d'audience) ne voit jamais une page en cache et n'en alimente jamais |
| `Authorization` | idem (`$mc_authorization`) | idem (jeton Bearer du MCP, Basic) |
| Paramètres d'URL (`?utm_…`, `?ref=`) | idem (`$mc_args`, non vide) | la clé n'a pas de query : on contourne plutôt que de resservir une page pour un autre paramètre ou de créer une entrée par valeur aléatoire |
| Réponse avec `Set-Cookie` | `proxy_no_cache $mc_set_cookie` (`$upstream_http_set_cookie`) | jamais enregistrée ; le cookie reste transmis à ce visiteur seul |
| Statut | `proxy_cache_valid 200 10s` | ni 301/302, ni 404, ni 5xx |
| Clé | `$scheme$host$uri` | sans cookie, sans paramètre |
| Doublons | `proxy_cache_lock on` (5 s) | une seule requête va vers Node, les identiques attendent |
| Périmé | `proxy_cache_use_stale updating error timeout`, pas de `background_update` | une copie périmée n'est servie que pendant un rafraîchissement en cours ou une panne de Node |
| Zone | `jesuis_pro_pages`, 1 Mo de clés, `max_size=50m`, `inactive=1m`, dossier `/var/cache/nginx/jesuis-pro-pages` | distincte de `jesuis_pro_statique` : ne peut pas évincer les fichiers statiques |

**Cohérence avec l'application (lue, non modifiée)** : l'accueil redirige un utilisateur **connecté** vers `/studio` (`app/middleware/accueil-connecte.global.ts`, `useUserSession().loggedIn`). La session Better Auth est un **cookie** : tout visiteur connecté envoie `Cookie` et contourne donc le cache (`X-Cache-Status: BYPASS`), il n'est jamais servi avec une page produite pour un anonyme. Cette redirection est faite côté application ; sans le contournement, un anonyme pourrait aussi bien recevoir la page « connectée » d'un autre. Lecture du code de `/`, de `/tarifs` et des middlewares serveur : aucun nonce, jeton CSRF, géolocalisation ni langue négociée (`Accept-Language`, `User-Agent` : lus seulement dans le navigateur) ; la seule valeur variable est l'année du pied de page (`new Date().getFullYear()`) et, pour `/tarifs`, les tarifs lus en base (périmés au plus 10 s). L'application pose `Cache-Control: no-cache` et `X-Accel-Expires: 10` sur ces pages (`server/plugins/cache-public.ts`) : nginx les **ignore** (`proxy_ignore_headers`) et ne suit que `proxy_cache_valid`, tandis que le navigateur reçoit `no-cache` inchangé (il revalide à chaque visite : aucune page n'est figée côté navigateur).

En-têtes : la redirection `www` vers l'apex, `Content-Type`, `X-Robots-Tag` de l'application (noindex en préproduction), le canonique et les en-têtes de sécurité sont inchangés. Une location qui déclare un `add_header` ne reçoit pas ceux du `server` : le snippet répète donc exactement ceux du snippet des fichiers statiques (HSTS, Alt-Svc, X-Frame-Options, nosniff, Referrer-Policy) et ajoute `X-Cache-Status`.

### 18.1 Prérequis (M)

```bash
# Utilisateur réel des processus nginx (sur ce VPS : www-data ; avec le dépôt nginx.org : nginx) :
grep -E '^\s*user\s' /etc/nginx/nginx.conf                # attendu : « user www-data; »
ps -o user= -C nginx | sort -u                             # « www-data » et « root » (le maître)
# Dossier de cache DÉDIÉ, propriété de cet utilisateur (remplacer www-data si la commande du dessus répond autre chose) :
sudo install -d -o www-data -g www-data -m 0700 /var/cache/nginx/jesuis-pro-pages
ls -ld /var/cache/nginx/jesuis-pro-pages                   # attendu : drwx------ www-data www-data
df -h /var/cache                                           # max_size = 50 Mo : négligeable
```

### 18.2 Installation (M)

Le site réel (`/etc/nginx/sites-available/jesuis-pro.conf`) = l'exemple du dépôt + l'`include` du cache statique + le bloc « Cache nginx », sans la ligne `X-Robots-Tag noindex` du `server` : **ne pas le remplacer** par l'exemple, y reporter seulement les deux ajouts ci-dessous.

```bash
# 1) Les deux fichiers du microcache, hors conf.d/ et sites-enabled/ (jamais inclus automatiquement) :
sudo cp deploy/nginx/brandself-microcache-accueil.conf          /etc/nginx/brandself-microcache-accueil.conf
sudo cp deploy/nginx/brandself-microcache-accueil-location.conf /etc/nginx/brandself-microcache-accueil-location.conf
# 2) Sauvegarde du site avant modification (sert au retour arrière) :
sudo cp -a /etc/nginx/sites-available/jesuis-pro.conf /etc/nginx/sites-available/jesuis-pro.conf.avant-microcache
# 3) Reporter dans le site (sudoedit /etc/nginx/sites-available/jesuis-pro.conf) :
#    a) `include /etc/nginx/brandself-microcache-accueil.conf;` au niveau http (à côté de l'include du cache statique, avant les `server`) ;
#    b) les deux location `= /` et `= /tarifs` (bloc « Microcache de l'accueil » de l'exemple), juste APRÈS « Fin du cache nginx » et avant `location / {`.
#    Comparer ensuite à l'exemple du dépôt : seules doivent subsister les différences connues (ligne noindex absente, etc.) :
sudo diff <(sed 's/[[:space:]]*$//' deploy/nginx/jesuis-pro.conf.example) <(sudo sed 's/[[:space:]]*$//' /etc/nginx/sites-available/jesuis-pro.conf)
# 3 bis) Si le site réel pose encore `add_header X-Robots-Tag "noindex, nofollow" always;` au niveau `server` (préproduction), les deux location
#    ne l'héritent pas : ajouter la MÊME ligne dans /etc/nginx/brandself-microcache-accueil-location.conf installé (l'application pose aussi
#    son propre noindex tant que NUXT_PUBLIC_SITE_ENV=staging). Au lancement (ligne retirée du site) : ne rien ajouter.
# 4) Syntaxe PUIS rechargement (jamais restart) :
sudo nginx -t && sudo systemctl reload nginx
# Vérification : « syntax is ok » / « test is successful », puis :
systemctl is-active nginx                                  # active
```

Si `nginx -t` répond `open() "/var/cache/nginx/jesuis-pro-pages" failed` ou `cannot create`, le dossier manque ou n'a pas le bon propriétaire : revenir au §18.1.

### 18.3 Vérification (M)

```bash
H() { curl -sI "$@" | grep -iE '^(HTTP|x-cache-status|cache-control|x-robots-tag|content-type)'; }
# --- MISS puis HIT (en moins de 10 s) ---
for i in 1 2; do H https://jesuis.pro/; done           # attendu : 1er « x-cache-status: MISS », 2e « x-cache-status: HIT »
for i in 1 2; do H https://jesuis.pro/tarifs; done     # idem
curl -s -o /dev/null -w 'temps %{time_total}s\n' https://jesuis.pro/     # HIT : le temps restant est le réseau (comparer à AVANT l'installation)
sleep 11; H https://jesuis.pro/                          # attendu : EXPIRED (ou MISS) puis de nouveau HIT : la page ne reste pas figée
# --- Contournement : jamais lu, jamais écrit ---
H -H 'Cookie: better-auth.session_token=essai' https://jesuis.pro/        # attendu : x-cache-status: BYPASS
H -H 'Cookie: pref=1' https://jesuis.pro/tarifs                            # BYPASS (tout cookie, pas seulement la session)
H -H 'Authorization: Bearer essai' https://jesuis.pro/                    # BYPASS
H 'https://jesuis.pro/?utm_source=essai'                                  # BYPASS (paramètres d'URL)
# Un contournement n'alimente pas le cache : après lui, une requête anonyme est servie comme avant (HIT si l'entrée était fraîche, sinon MISS).
# --- Ce qui ne doit JAMAIS être en cache : aucune ligne x-cache-status ---
for P in /studio /connexion /onboarding /api/health /tarifs/ /_nuxt/builds/latest.json; do
  echo "== $P : $(curl -sI "https://jesuis.pro$P" | grep -ic '^x-cache-status')"; done     # attendu : 0 pour chacun
# --- Une page de vitrine publiée (remplacer par un nom réel, ex. cabrel-levis) : jamais en cache, 0 ligne ---
curl -sI https://jesuis.pro/cabrel-levis | grep -ic '^x-cache-status'      # attendu : 0
# --- Pas de fuite : une requête avec cookie ne reçoit jamais la copie anonyme (BYPASS ci-dessus) et la copie ne porte aucun Set-Cookie ---
curl -sI https://jesuis.pro/ | grep -ic '^set-cookie'                      # attendu : 0
# --- Taux de réussite, depuis le journal (champ cs=) ---
sudo grep -E '"(GET|HEAD) (/|/tarifs) HTTP' /var/log/nginx/jesuis.pro.access.log | grep -o 'cs=[A-Z]*' | sort | uniq -c | sort -rn
```

Ne rien affirmer sur le gain sans le `rt` moyen de `/` **avant** et **après** (journal, champs `rt=` et `cs=`).

### 18.4 Retour arrière (M)

Sans perte de données (copies seulement) ni coupure : un `reload`.

```bash
# 1) Revenir au site d'avant (ou retirer à la main l'include du microcache ET les deux location `= /` et `= /tarifs`) :
sudo cp -a /etc/nginx/sites-available/jesuis-pro.conf.avant-microcache /etc/nginx/sites-available/jesuis-pro.conf
# 2) Syntaxe PUIS rechargement (jamais restart) :
sudo nginx -t && sudo systemctl reload nginx
# Vérification : plus aucun x-cache-status sur / et /tarifs (curl -sI https://jesuis.pro/ | grep -ic x-cache-status : 0) ; le site répond comme avant.
# 3) Vider le cache (facultatif). Après le reload ci-dessus, l'include est retiré : le dossier n'est plus utilisé par nginx, on peut supprimer le CONTENU :
sudo grep -rn 'jesuis-pro-pages' /etc/nginx/ | grep -v '^/etc/nginx/brandself-microcache-accueil.conf'   # attendu : aucune ligne dans le site
sudo find /var/cache/nginx/jesuis-pro-pages -mindepth 1 -delete
# Retrait d'urgence sans toucher au site : mettre `proxy_cache_bypass 1;` dans /etc/nginx/brandself-microcache-accueil-location.conf, nginx -t, reload.
```

**Vider le cache sans retour arrière** : `sudo find /var/cache/nginx/jesuis-pro-pages -mindepth 1 -delete` (nginx le traite comme un cache vide).

### 18.5 Risques et garde-fous

- **Page périmée jusqu'à 10 s après un déploiement** : pendant ce délai, `/` et `/tarifs` peuvent encore être l'ancienne version. Le HTML référence des fichiers `/_nuxt/<empreinte>.js` : `/_nuxt/builds/latest.json` n'est pas mis en cache et l'ancien build reste servi par l'application tant que ses fichiers existent. Attention si le déploiement supprime les anciens fichiers du build : pendant au plus 10 s une page en cache peut référencer un fichier disparu (404, rechargement par Nuxt). Après un déploiement, vider si besoin : `sudo find /var/cache/nginx/jesuis-pro-pages -mindepth 1 -delete`. Une panne de Node sert la dernière copie connue ; `inactive=1m` se compte depuis le dernier accès, donc tant que des visiteurs la demandent la copie n'expire pas (pas de limite d'âge pendant une panne soutenue ; une copie jamais redemandée est supprimée après 1 min).
- **Tarifs modifiés par l'administration** : visibles au plus 10 s plus tard pour les anonymes.
- **Visiteur avec un cookie d'audience ou de préférence** : toujours `BYPASS`, donc sans gain. Voulu : on ne distingue pas les cookies. Si un jour un cookie anonyme est posé à tous (analytics), le microcache ne sert plus à rien : le taux `cs=HIT` du journal le montrera.
- **Ruée sur la même page** : `proxy_cache_lock` limite à une requête vers Node ; les autres attendent au plus 5 s.
- **Les paramètres d'URL contournent le cache** : une campagne `?utm_…` envoyant beaucoup de trafic ne profite pas du microcache (sûr, mais lent). Si cela devient le cas, retirer `$mc_args` d'abord après avoir vérifié que l'application ignore ces paramètres.
- **Syntaxe** : les fichiers du dépôt ont été relus et testés par `tests/unit/deploy-microcache-accueil.test.ts`, mais aucun `nginx -t` n'a été exécuté avant ce document : le premier `nginx -t` du VPS (§18.2) fait foi.

## 19. Explorer (annuaire) : frein d'urgence

Explorer est **ouvert par défaut**. Le fermer sans toucher au reste du site se fait avec deux variables, à poser ensemble :

| Variable | Où | Effet |
|---|---|---|
| `EXPLORER_PUBLIC=false` | environnement du serveur (`/opt/brandself/.env`) | `/explorer/**` et `/api/explorer/**` répondent 404 (même corps pour une page et pour l'API) ; le sitemap d'Explorer devient vide. |
| `NUXT_PUBLIC_EXPLORER_PUBLIC=false` | même fichier | masque le lien « Explorer » du pied de page (sinon il mènerait à un 404). Le pied de page de `/` reste figé jusqu'à 10 s par le microcache (§18). |

Après modification : `docker compose up -d` pour recréer le conteneur de l'application. Rien d'autre ne change : les vitrines, le studio et les réservations ne dépendent pas d'Explorer.

La migration 0039 réécrit la table `vitrines` (colonne calculée `explorer_texte`) sous verrou exclusif : à déployer hors des heures de pointe.
