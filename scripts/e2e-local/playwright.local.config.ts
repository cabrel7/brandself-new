import path from 'node:path'
import { defineConfig } from '@playwright/test'
import configCommune from '../../playwright.config'
import { choisirNavigateur } from './navigateur'

// Configuration de `pnpm e2e:local` : celle de la CI (délais, workers, exclusions, projets), sauf les services, le navigateur et les
// dossiers. À lancer par lancer.sh, jamais directement.

const RACINE = path.resolve(import.meta.dirname, '../..')
const URL_APP = 'http://localhost:3000'
const DELAI_SERVEUR_MS = 300_000
const DELAI_ARRET_SERVEUR_MS = 10_000

const resultats = process.env.E2E_LOCAL_RESULTATS
if (!process.env.E2E_LOCAL_DONNEES || !resultats) {
  throw new Error('Configuration réservée à « pnpm e2e:local <fichier> » : elle a besoin de la base et du Redis jetables.')
}

const navigateur = choisirNavigateur(process.env.E2E_CHROMIUM_PATH)
// La configuration est relue par chaque worker : un seul affichage, dans le processus principal.
if (process.env.TEST_WORKER_INDEX === undefined) console.log(`[tests locaux] ${navigateur.message}`)

// `--dotenv /dev/null` : `nuxt dev` ne charge aucun `.env`. Worker sans `--env-file`, pour la même raison.
const COMMANDE_APP = 'node_modules/.bin/nuxt dev --dotenv /dev/null'
const COMMANDE_WORKER = 'node node_modules/tsx/dist/cli.mjs worker/index.ts'

export default defineConfig({
  ...configCommune,
  testDir: path.join(RACINE, 'e2e'),
  outputDir: path.join(resultats, 'playwright'),
  // e2e/global-setup.ts viserait le Redis du système (6379) en l'absence de `.env` : lancer.sh joue le seed sur la base privée.
  globalSetup: undefined,
  webServer: {
    command: `node_modules/.bin/concurrently -k -n app,worker "${COMMANDE_APP}" "${COMMANDE_WORKER}" > "$E2E_LOCAL_RESULTATS/serveur.log" 2>&1`,
    cwd: RACINE,
    url: URL_APP,
    reuseExistingServer: false,
    timeout: DELAI_SERVEUR_MS,
    gracefulShutdown: { signal: 'SIGTERM', timeout: DELAI_ARRET_SERVEUR_MS },
  },
  projects: configCommune.projects?.map((projet) => ({
    ...projet,
    use: { ...projet.use, launchOptions: { ...projet.use?.launchOptions, executablePath: navigateur.executablePath } },
  })),
})
