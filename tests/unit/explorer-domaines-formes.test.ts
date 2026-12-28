// Explorer : navigation, page « Domaines », forme des listes selon leur nombre, villes d'un pays (fonctions pures).
import { describe, expect, it } from 'vitest'
import type { CarteServiceExplorerDTO, RayonServicesExplorerDTO } from '../../shared/dto/explorer'
import { DOMAINES_DU_JOUR, colonnesSansOrpheline, composerDomaines, estLaVille, formeListe, illustrationsDomaines, illustrerDomaines, metierCorrespond, villesDuPays } from '../../app/utils/explorer-accueil'
import { CHEMIN_DOMAINES, NAV_EXPLORER, NAV_EXPLORER_BAS, entreeActive } from '../../app/utils/explorer-nav'
import { construireGrapheExplorer, construireMetasExplorer } from '../../app/utils/explorer-seo'

const actives = (chemin: string): string[] => NAV_EXPLORER.filter((entree) => entreeActive(entree, chemin)).map(({ libelle }) => libelle)

describe('navigation : une seule entrée active, barre finale ignorée', () => {
  it.each([
    ['/explorer', 'Explorer'], ['/explorer/', 'Explorer'], ['/explorer/professionnels/', 'Professionnels'], ['/explorer/services', 'Services'],
    ['/explorer/categories', 'Domaines'], ['/explorer/categories/', 'Domaines'], ['/explorer/categories/photographe', 'Domaines'],
  ])('%s : %s', (chemin, attendue) => {
    expect(actives(chemin)).toEqual([attendue])
  })
  it('un lieu, ou un chemin qui commence pareil, n’active rien', () => {
    expect(actives('/explorer/lieux/cm')).toEqual([])
    expect(actives('/explorer/services-autres')).toEqual([])
  })
  it('aucune entrée ne mène à une ancre', () => {
    for (const { to } of NAV_EXPLORER) expect(to).not.toContain('#')
    expect(NAV_EXPLORER.map(({ libelle }) => libelle)).toEqual(['Explorer', 'Professionnels', 'Services', 'Réalisations', 'Domaines'])
    expect(NAV_EXPLORER_BAS.map(({ court }) => court)).toEqual(['Explorer', 'Professionnels', 'Services', 'Domaines'])
  })
})

describe('villesDuPays : jamais un sous-titre faux', () => {
  const douala = { libelle: 'Douala', nombre: 2 }
  it('une ville ou plusieurs, quand elles font bien le total', () => {
    expect(villesDuPays(2, [douala])).toBe('Douala')
    expect(villesDuPays(3, [douala, { libelle: 'Kribi', nombre: 1 }])).toBe('dans 2 villes')
  })
  it('rien quand des vitrines n’ont pas de ville reconnue, ou aucune ville', () => {
    expect(villesDuPays(3, [douala])).toBeNull()
    expect(villesDuPays(2, [])).toBeNull()
  })
})

describe('estLaVille', () => {
  it('casse, accents et tirets ignorés', () => {
    expect(estLaVille('fresnes', 'Fresnes')).toBe(true)
    expect(estLaVille(' yaounde', 'Yaoundé')).toBe(true)
    expect(estLaVille('Pointe Noire', 'Pointe-Noire')).toBe(true)
    expect(estLaVille(null, 'Douala')).toBe(false)
    expect(estLaVille('Porto', 'Porto-Novo')).toBe(false)
  })
})

describe('forme d’une liste selon le nombre', () => {
  it('1 : une grande ; 2 et 4 : deux colonnes ; 3 : une grande et deux petites ; au-delà : grille', () => {
    expect([1, 2, 3, 4, 5, 24].map(formeListe)).toEqual(['seule', 'duo', 'trio', 'duo', 'grille', 'grille'])
  })
  it('la dernière rangée n’a jamais une carte seule, de 3 à 60 cartes', () => {
    for (const preferees of [[4, 3, 5], [3, 4, 5], [4, 5, 3]]) {
      for (let cellules = 3; cellules <= 60; cellules += 1) expect(cellules % colonnesSansOrpheline(cellules, preferees), `${cellules}`).not.toBe(1)
    }
  })
})

describe('metierCorrespond : qui peut être en vedette', () => {
  it.each([['Photographe de mariage', 'Photographe'], ['Développeuse web', 'Développeur web'], ['Avocate d’affaires', 'Avocat'], ['Couturière', 'Couturier'], ['Expert comptable', 'Expert-comptable']])('%s répond à %s', (metier, libelle) => {
    expect(metierCorrespond(metier, libelle)).toBe(true)
  })
  it.each([['Vidéaste', 'Photographe'], ['Conseiller en image', 'Conseiller financier'], ['Tailleur', 'Couturier'], ['', 'Avocat'], ['Avocat', '']])('%s ne répond pas à %s', (metier, libelle) => {
    expect(metierCorrespond(metier, libelle)).toBe(false)
  })
})

describe('page « Domaines »', () => {
  const image = { id: 'm', url: '/m', srcset: '', largeur: 10, hauteur: 10 }
  const service = (metier: string, avecImage: boolean): CarteServiceExplorerDTO => ({
    slug: metier, titre: metier, inclus: [], dureeMin: null, tarif: 'devis', prixMontant: null, prixDevise: null, image: avecImage ? image : null,
    vitrine: { username: metier, nomAffiche: metier, metier, ville: null },
  })
  const rayons: RayonServicesExplorerDTO[] = [{ slug: 'sante', libelle: 'Santé', nombre: 3, services: [service('Infirmier', false), service('Infirmière à domicile', true), service('Pédiatre', true)] }]
  const domaines = [{ slug: 'sante', libelle: 'Santé', nombre: 2 }, { slug: 'mode-couture', libelle: 'Mode et couture', nombre: 0 }, { slug: 'conseil-management', libelle: 'Conseil', nombre: 0 }]

  it('photo d’un service réel, sinon celle du besoin associé, sinon aucune ; métiers sans doublon', () => {
    const [sante, mode, conseil] = illustrerDomaines(domaines, illustrationsDomaines(rayons))
    expect(sante).toMatchObject({ href: '/explorer/categories/sante', photo: image, metiers: ['Infirmier', 'Pédiatre'] })
    expect(mode?.photo?.url).toBe('/explorer/besoins/couture-atelier.webp')
    expect(mode?.metiers).toEqual([])
    expect(conseil?.photo).toBeNull()
  })

  it('la page ne garde des services qu’une photo et des métiers', () => {
    expect(illustrationsDomaines(rayons)).toEqual({ sante: { photo: image, metiers: ['Infirmier', 'Pédiatre'] } })
    // La photo choisie par l'API (un travail) l'emporte sur l'image d'un service.
    const travail = { ...image, id: 'travail' }
    expect(illustrationsDomaines(rayons.map((rayon) => ({ ...rayon, photo: travail }))).sante?.photo).toEqual(travail)
  })

  describe('composerDomaines', () => {
    const domaine = (n: number, nombre = 1, avecPhoto = true) => ({ slug: `d${n}`, libelle: `D${n}`, href: `/d${n}`, nombre, metiers: [], photo: avecPhoto ? image : null })
    const treize = Array.from({ length: 13 }, (_, n) => domaine(n))
    const jour = (n: number): Date => new Date(n * 86_400_000)

    it('quatre en grand, les autres en liste dans l’ordre de l’API : aucun perdu ni répété', () => {
      for (let n = 0; n < 30; n += 1) {
        const { duJour, autres } = composerDomaines(treize, jour(n))
        expect(duJour).toHaveLength(DOMAINES_DU_JOUR)
        expect([...duJour, ...autres].map((d) => d.slug).sort()).toEqual(treize.map((d) => d.slug).sort())
        expect(autres).toEqual(treize.filter((d) => autres.includes(d)))
      }
    })
    it('chaque domaine passe en grand à son tour', () => {
      const vus = new Set(Array.from({ length: 13 }, (_, n) => composerDomaines(treize, jour(n)).duJour.map((d) => d.slug)).flat())
      expect(vus.size).toBe(13)
    })
    it('jamais en grand sans vitrine ni photo', () => {
      const { duJour, autres } = composerDomaines([domaine(0, 0), domaine(1, 2, false), domaine(2)], jour(5))
      expect(duJour.map((d) => d.slug)).toEqual(['d2'])
      expect(autres.map((d) => d.slug)).toEqual(['d0', 'd1'])
      expect(composerDomaines([], jour(5))).toEqual({ duJour: [], autres: [] })
    })
  })

  it('SEO : titre et canonique propres, jamais « 0 vitrine », JSON-LD qui liste les domaines', () => {
    const params = { siteUrl: 'https://jesuis.pro', chemin: `${CHEMIN_DOMAINES}/`, type: 'domaines', libelle: 'Tous les domaines', description: 'Choisissez un domaine.', page: 1, indexable: true } as const
    const metas = construireMetasExplorer({ ...params, total: 48 })
    expect(metas).toEqual({ titre: 'Tous les domaines : trouvez un professionnel | jesuis.pro', description: 'Choisissez un domaine. 48 vitrines à découvrir.', canonique: 'https://jesuis.pro/explorer/categories', robots: null })
    expect(construireMetasExplorer({ ...params, total: 0 }).description).toBe('Choisissez un domaine.')
    const [page] = construireGrapheExplorer({ siteUrl: params.siteUrl, chemin: CHEMIN_DOMAINES, titre: 't', description: 'd', vitrines: [], liens: illustrerDomaines(domaines, {}), page: 1, fil: [] }) as { mainEntity: { numberOfItems: number, itemListElement: { url: string }[] } }[]
    expect(page?.mainEntity.numberOfItems).toBe(3)
    expect(page?.mainEntity.itemListElement[0]?.url).toBe('https://jesuis.pro/explorer/categories/sante')
  })
})
