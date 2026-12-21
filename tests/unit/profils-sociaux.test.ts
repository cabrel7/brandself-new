// Profils sociaux publics (schema.org `sameAs`) : liste blanche, https, dédoublonnage, borne, aucun contact direct.
import { describe, expect, it } from 'vitest'
import { PROFILS_SOCIAUX_MAX, profilsSociauxPublics } from '../../shared/plateformes'
import { noeudPersonne } from '../../app/utils/seo-schema'
import type { SchemaVitrineSource } from '../../app/utils/seo-schema'

const vitrine: SchemaVitrineSource = {
  username: 'cabrel-levis',
  nomAffiche: 'Cabrel Levis',
  prenom: 'Cabrel',
  nom: 'Levis',
  titre: null,
  metier: 'Développeur',
  ville: 'Douala',
  pays: 'CM',
  accroche: null,
  photo: null,
}

const reseau = (url: string) => ({ type: 'reseau', url })
const libre = (url: string) => ({ type: 'libre', url })

describe('profilsSociauxPublics', () => {
  it('should keep the whitelisted platforms in display order', () => {
    const profils = profilsSociauxPublics([
      reseau('https://www.linkedin.com/in/cabrel-levis'),
      reseau('https://instagram.com/cabrel'),
      reseau('https://x.com/cabrel'),
      libre('https://www.youtube.com/@cabrel'),
      libre('https://t.me/cabrel'),
      reseau('https://www.tiktok.com/@cabrel'),
      reseau('https://facebook.com/cabrel'),
    ])
    expect(profils.map((p) => p.plateforme)).toEqual(['linkedin', 'instagram', 'x', 'youtube', 'telegram', 'tiktok', 'facebook'])
  })

  it('should never expose whatsapp, mail, phone or internal page links', () => {
    expect(profilsSociauxPublics([
      { type: 'whatsapp', url: 'https://wa.me/237600000000' },
      { type: 'email', url: 'mailto:a@b.cm' },
      { type: 'telephone', url: 'tel:+237600000000' },
      { type: 'vitrine', url: '/cabrel-levis/services' },
      libre('https://wa.me/237600000000'),
      libre('mailto:a@b.cm'),
      libre('tel:+237600000000'),
    ])).toEqual([])
  })

  it('should reject http, credentials, bare domains, shorteners and unknown hosts', () => {
    expect(profilsSociauxPublics([
      reseau('http://linkedin.com/in/x'),
      reseau('https://user:pw@linkedin.com/in/x'),
      reseau('https://linkedin.com'),
      reseau('https://linkedin.com/'),
      reseau('https://lnkd.in/abc'),
      reseau('https://youtu.be/abc'),
      reseau('https://telegram.org/faq'),
      reseau('https://notlinkedin.com/in/x'),
      reseau('https://exemple.com/profil'),
      reseau('javascript:alert(1)'),
      reseau('pas une url'),
    ])).toEqual([])
  })

  it('should deduplicate the same profile whatever the case, www or trailing slash', () => {
    const profils = profilsSociauxPublics([
      reseau('https://linkedin.com/in/cabrel'),
      reseau('https://www.LinkedIn.com/in/cabrel/'),
      libre('https://linkedin.com/in/cabrel'),
    ])
    expect(profils).toHaveLength(1)
  })

  it('should cap the list', () => {
    const beaucoup = Array.from({ length: PROFILS_SOCIAUX_MAX + 5 }, (_, i) => reseau(`https://instagram.com/profil${i}`))
    expect(profilsSociauxPublics(beaucoup)).toHaveLength(PROFILS_SOCIAUX_MAX)
  })
})

describe('noeudPersonne : sameAs', () => {
  it('should carry sameAs when public social profiles exist', () => {
    const node = noeudPersonne(vitrine, [], [reseau('https://linkedin.com/in/cabrel-levis'), libre('https://instagram.com/cabrel')], 'https://jesuis.pro')
    expect(node.sameAs).toEqual(['https://linkedin.com/in/cabrel-levis', 'https://instagram.com/cabrel'])
  })

  it('should omit sameAs without social profiles, and never carry whatsapp or mailto', () => {
    const node = noeudPersonne(vitrine, [], [{ type: 'whatsapp', url: 'https://wa.me/237600000000' }, { type: 'email', url: 'mailto:a@b.cm' }], 'https://jesuis.pro')
    expect('sameAs' in node).toBe(false)
    expect(noeudPersonne(vitrine, [], [], 'https://jesuis.pro').sameAs).toBeUndefined()
  })
})
