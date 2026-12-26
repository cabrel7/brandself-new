import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'

/** Exécutables possibles dans un dossier de révision, du préféré (sans interface, comme en CI) au repli. */
const EXECUTABLES = [
  { prefixe: 'chromium_headless_shell-', chemins: ['chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-linux/headless_shell'] },
  { prefixe: 'chromium-', chemins: ['chrome-linux64/chrome', 'chrome-linux/chrome'] },
] as const

const FORMAT_DOSSIER_ATTENDU = /^chromium(?:_headless_shell)?-(\d+)$/

interface NavigateurTrouve {
  revision: number
  executable: string
}

export interface ChoixNavigateur {
  /** Absent : Playwright utilise la révision qu'il attend, comme en CI. */
  executablePath?: string
  message: string
}

/** Cache des navigateurs et révision attendue, déduits du chemin annoncé par Playwright (respecte PLAYWRIGHT_BROWSERS_PATH). */
function lireAttendu(): { cache: string, revision: number } {
  const chemin = chromium.executablePath()
  const segments = chemin.split(path.sep)
  const index = segments.findIndex((segment) => FORMAT_DOSSIER_ATTENDU.test(segment))
  const revision = FORMAT_DOSSIER_ATTENDU.exec(segments[index] ?? '')?.[1]
  if (!revision) throw new Error(`Révision de Chromium illisible dans « ${chemin} » : indiquez E2E_CHROMIUM_PATH.`)
  return { cache: segments.slice(0, index).join(path.sep), revision: Number(revision) }
}

function listerNavigateurs(cache: string): NavigateurTrouve[] {
  if (!existsSync(cache)) return []
  const dossiers = readdirSync(cache)
  return EXECUTABLES.flatMap(({ prefixe, chemins }) =>
    dossiers
      .filter((dossier) => dossier.startsWith(prefixe))
      .flatMap((dossier) => chemins.map((chemin) => ({
        revision: Number(dossier.slice(prefixe.length)),
        executable: path.join(cache, dossier, chemin),
      })))
      .filter(({ revision, executable }) => Number.isInteger(revision) && existsSync(executable)),
  )
}

/** E2E_CHROMIUM_PATH, sinon la révision attendue, sinon la plus récente du cache. N'installe jamais rien. */
export function choisirNavigateur(cheminImpose: string | undefined): ChoixNavigateur {
  if (cheminImpose) {
    if (!existsSync(cheminImpose)) throw new Error(`E2E_CHROMIUM_PATH : fichier introuvable (${cheminImpose}).`)
    return { executablePath: cheminImpose, message: `Chromium imposé par E2E_CHROMIUM_PATH : ${cheminImpose}` }
  }
  const attendu = lireAttendu()
  // Tri stable : à révision égale, la version sans interface reste la première.
  const [plusRecent, ...autres] = listerNavigateurs(attendu.cache).sort((a, b) => b.revision - a.revision)
  if (!plusRecent) {
    throw new Error(`Aucun Chromium dans ${attendu.cache} : lancez « pnpm exec playwright install chromium » ou indiquez E2E_CHROMIUM_PATH.`)
  }
  const exact = [plusRecent, ...autres].find(({ revision }) => revision === attendu.revision)
  if (exact) return { executablePath: exact.executable, message: `Chromium révision ${attendu.revision}, la même qu'en CI.` }
  return {
    executablePath: plusRecent.executable,
    message: `ATTENTION, navigateur différent de la CI : Chromium révision ${plusRecent.revision} (CI : ${attendu.revision}).`,
  }
}
