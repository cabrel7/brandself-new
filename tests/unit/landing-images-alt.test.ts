// Images décoratives de la page d'accueil : `alt=""` écrit tel quel dans le HTML rendu.
// Sur `<NuxtImg alt="">`, Vue rend l'attribut sans valeur (`alt`), que des audits comptent comme absent : les photos
// passent par `<NuxtImg custom>` et un `<img alt="">` littéral. Les textes « Photo provisoire » ne sont plus indexables.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { IMAGES } from '../../app/data/landing'

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const lire = (fichier: string) => readFileSync(path.join(RACINE, 'app/components/marketing', fichier), 'utf8')

const COMPOSANTS_PHOTO = ['CadreVitrineGoogle.vue', 'CadreRealisation.vue', 'CadreServices.vue', 'CadreLienBio.vue', 'PourQui.vue']

describe('photos décoratives de la page d’accueil', () => {
  it.each(COMPOSANTS_PHOTO)('should render %s photos through a literal alt="" on a native img', (fichier) => {
    const source = lire(fichier)

    expect(source).toContain('<NuxtImg v-slot="{ imgAttrs, src }" custom')
    expect(source).toMatch(/<img[^>]*\balt=""/s)
    expect(source).not.toMatch(/<NuxtImg(?![^>]*\bcustom\b)[^>]*\balt=/s)
    expect(source).not.toMatch(/:alt=/)
  })

  it('should not publish the "Photo provisoire" wording and should label the example photos as examples', () => {
    for (const image of Object.values(IMAGES)) expect(image.alt).not.toMatch(/provisoire/i)
    for (const [cle, image] of Object.entries(IMAGES)) {
      if (cle !== 'google') expect(image.alt, cle).toMatch(/d’exemple/)
    }
  })
})
