import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// Le pied de page de `/` et de `/tarifs` ne mène jamais à une page en 404 : le lien vers Explorer dépend du drapeau public.
// Le projet Vitest n'a pas de plugin Vue : on vérifie le source (comme composants-explorer-sources.test.ts).

const PIED = readFileSync(resolve(__dirname, '../../app/components/marketing/Pied.vue'), 'utf8')
const CONFIG = readFileSync(resolve(__dirname, '../../nuxt.config.ts'), 'utf8')

describe('lien « Explorer » du pied de page', () => {
  it('Given le drapeau public Then l\'élément de liste est rendu seulement s\'il est ouvert', () => {
    expect(PIED).toMatch(/useRuntimeConfig\(\)\.public\.explorerPublic/)
    expect(PIED).toMatch(/<li v-if="explorerOuvert">\s*<NuxtLink :to="EXPLORER_CHEMIN"/)
  })
  it('Given la configuration Nuxt Then le drapeau est exposé en configuration publique', () => {
    expect(CONFIG).toMatch(/explorerPublic = explorerPublicDepuis\(process\.env\)/)
    expect(CONFIG).toMatch(/public: \{[\s\S]*explorerPublic,/)
  })
})
