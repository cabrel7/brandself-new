// FAQPage de la page d'accueil : mêmes questions et mêmes réponses que la FAQ affichée, en texte brut.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { FAQ } from '../../app/data/landing'
import { construireFaqPage } from '../../app/utils/seo-faq'

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const lire = (fichier: string) => readFileSync(path.join(RACINE, fichier), 'utf8')

describe('construireFaqPage', () => {
  it('should emit one question per displayed FAQ entry, in the same order and with the same wording', () => {
    const faq = construireFaqPage(FAQ)

    expect(faq?.['@type']).toBe('FAQPage')
    expect(faq?.mainEntity.map(q => q.name)).toEqual(FAQ.map(q => q.question))
    expect(faq?.mainEntity.map(q => q.acceptedAnswer.text)).toEqual(FAQ.map(q => q.reponse))
    for (const q of faq?.mainEntity ?? []) {
      expect(q['@type']).toBe('Question')
      expect(q.acceptedAnswer['@type']).toBe('Answer')
    }
  })

  it('should never contain markup in the displayed FAQ nor in the emitted text', () => {
    const json = JSON.stringify(construireFaqPage(FAQ))

    expect(json).not.toMatch(/<\/?[a-z][^>]*>/i)
    expect(json).not.toMatch(/&[a-z]+;/i)
  })

  it('should keep quotes, apostrophes and accents verbatim and survive a JSON round trip', () => {
    const source = [{ question: 'Qu’est-ce que « jesuis.pro » ?', reponse: 'Une "vitrine" : l\'essentiel, en 1 phrase.' }]
    const faq = construireFaqPage(source)

    expect(JSON.parse(JSON.stringify(faq))).toEqual(faq)
    expect(faq?.mainEntity[0]?.name).toBe(source[0]?.question)
    expect(faq?.mainEntity[0]?.acceptedAnswer.text).toBe(source[0]?.reponse)
  })

  it('should only normalise whitespace, never reword', () => {
    const faq = construireFaqPage([{ question: '  Combien   ça coûte ?\n', reponse: ' Gratuit\npour commencer. ' }])

    expect(faq?.mainEntity[0]?.name).toBe('Combien ça coûte ?')
    expect(faq?.mainEntity[0]?.acceptedAnswer.text).toBe('Gratuit pour commencer.')
  })

  it('should ignore incomplete entries and return null instead of an empty FAQPage', () => {
    expect(construireFaqPage([])).toBeNull()
    expect(construireFaqPage([{ question: 'Seule ?', reponse: '  ' }, { question: '', reponse: 'Orpheline.' }])).toBeNull()
    expect(construireFaqPage([{ question: 'Seule ?', reponse: '  ' }, { question: 'Q ?', reponse: 'R.' }])?.mainEntity).toHaveLength(1)
  })

  it('should not use the reserved words nor the internal wording of the product in the emitted FAQ', () => {
    expect(JSON.stringify(construireFaqPage(FAQ))).not.toMatch(/\bespace\b|\bbloc\b|\bmodule\b|\bwidget\b|\bsection\b/i)
  })
})

describe('source unique FAQ visible / FAQPage', () => {
  it('should build the FAQPage from the same FAQ array that Faq.vue displays', () => {
    expect(lire('app/components/marketing/Faq.vue')).toMatch(/v-for="\(item, index\) in FAQ"/)
    expect(lire('app/pages/index.vue')).toContain('construireFaqPage(FAQ)')
  })

  it('should not add the FAQPage to the pricing page', () => {
    expect(lire('app/pages/tarifs.vue')).not.toContain('construireFaqPage')
  })
})
