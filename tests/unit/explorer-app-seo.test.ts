// Explorer v1 (application) : SEO, fil d'Ariane, JSON-LD, pagination et lecture des paramètres d'adresse.
// Fonctions pures : aucune montée de composant (le projet Vitest n'a pas de plugin Vue ; le rendu est vérifié par
// lecture de source dans composants-explorer-sources.test.ts).
import { describe, expect, it } from 'vitest'
import type { CarteVitrineDTO } from '../../shared/dto/explorer'
import { EXPLORER_PAR_PAGE } from '../../shared/explorer'
import { filtreSlug, pageDepuisQuery, termeRechercheExplorer } from '../../app/composables/useExplorer'
import {
  construireFilExplorer,
  construireGrapheExplorer,
  construireMetasExplorer,
  directiveRobotsExplorer,
  libelleNombreProfessionnels,
  libelleNombreVitrines,
  localisationPays,
} from '../../app/utils/explorer-seo'
import type { ParamsMetasExplorer } from '../../app/utils/explorer-seo'
import {
  construirePaginationExplorer,
  entreesCategories,
  entreesLieux,
  entreesVilles,
  hrefPageExplorer,
} from '../../app/utils/explorer-liste'

const SITE = 'https://jesuis.pro'

function vitrine(username: string, nomAffiche = `Nom ${username}`): CarteVitrineDTO {
  return {
    username,
    nomAffiche,
    metier: 'Photographe',
    ville: 'Douala',
    accroche: 'Des images qui parlent.',
    photo: { id: `m-${username}`, url: `/medias/${username}.webp`, srcset: '', largeur: 400, hauteur: 400 },
  }
}

const base: ParamsMetasExplorer = {
  siteUrl: SITE,
  chemin: '/explorer/categories/photographie',
  type: 'categorie',
  libelle: 'Photographie',
  description: 'Portraits, mariages et reportages.',
  total: 12,
  page: 1,
  indexable: true,
}

describe('métadonnées', () => {
  it('titre de catégorie avec la marque, description et nombre réel, canonique absolue sans paramètres', () => {
    const metas = construireMetasExplorer({ ...base, chemin: '/explorer/categories/photographie/' })
    expect(metas.titre).toBe('Photographie : professionnels | jesuis.pro')
    expect(metas.description).toBe('Portraits, mariages et reportages. 12 vitrines à découvrir.')
    expect(metas.canonique).toBe('https://jesuis.pro/explorer/categories/photographie')
    expect(metas.canonique).not.toContain('?')
    expect(metas.robots).toBeNull()
  })

  it('titre de pays adapté au pays, de ville avec le pays', () => {
    expect(construireMetasExplorer({ ...base, type: 'pays', pays: 'cm', libelle: 'Cameroun', chemin: '/explorer/lieux/cm' }).titre)
      .toBe('Professionnels au Cameroun | jesuis.pro')
    expect(construireMetasExplorer({ ...base, type: 'pays', pays: 'FR', libelle: 'France', chemin: '/explorer/lieux/fr' }).titre)
      .toBe('Professionnels en France | jesuis.pro')
    expect(construireMetasExplorer({ ...base, type: 'ville', pays: 'cm', libelle: 'Douala', chemin: '/explorer/lieux/cm/douala' }).titre)
      .toBe('Professionnels à Douala (Cameroun) | jesuis.pro')
  })

  it('la description longue est raccourcie, le nombre réel reste entier et la limite est respectée', () => {
    const metas = construireMetasExplorer({ ...base, total: 1, description: 'Un texte très long. '.repeat(30) })
    expect(metas.description.length).toBeLessThanOrEqual(160)
    expect(metas.description.endsWith('1 vitrine à découvrir.')).toBe(true)
  })

  it('sans description, un texte de repli est construit', () => {
    expect(construireMetasExplorer({ ...base, description: null }).description).toBe('Les professionnels de Photographie présents sur jesuis.pro. 12 vitrines à découvrir.')
  })

  it('page 2 : titre distinct, canonique sans paramètres, noindex follow', () => {
    const metas = construireMetasExplorer({ ...base, page: 2 })
    expect(metas.titre).toBe('Photographie : professionnels (page 2) | jesuis.pro')
    expect(metas.canonique).toBe('https://jesuis.pro/explorer/categories/photographie')
    expect(metas.robots).toBe('noindex, follow')
  })
})

describe('robots', () => {
  it('indexable seulement page 1 avec indexable=true', () => {
    expect(directiveRobotsExplorer({ type: 'categorie', page: 1, indexable: true })).toBeNull()
    expect(directiveRobotsExplorer({ type: 'categorie', page: 1, indexable: false })).toBe('noindex, follow')
    expect(directiveRobotsExplorer({ type: 'pays', page: 2, indexable: true })).toBe('noindex, follow')
  })
  it('une recherche est toujours noindex, follow', () => {
    expect(directiveRobotsExplorer({ type: 'recherche', page: 1, indexable: true })).toBe('noindex, follow')
    expect(construireMetasExplorer({ ...base, type: 'recherche', libelle: 'plombier', chemin: '/explorer/recherche' }).robots).toBe('noindex, follow')
  })
})

describe('textes', () => {
  it('pluriel des nombres et pays', () => {
    expect(libelleNombreVitrines(1)).toBe('1 vitrine')
    expect(libelleNombreVitrines(5)).toBe('5 vitrines')
    expect(libelleNombreProfessionnels(1)).toBe('1 professionnel')
    expect(libelleNombreProfessionnels(0)).toBe('0 professionnel')
    expect(localisationPays('SN')).toBe('au Sénégal')
    expect(localisationPays('xx')).toBeNull()
  })
})

describe('fil d’Ariane', () => {
  it('catégorie : Explorer, ancêtres, page courante ajoutée si le serveur ne la donne pas', () => {
    const fil = construireFilExplorer({
      type: 'categorie',
      fil: [{ slug: 'creation', libelle: 'Création' }],
      titre: 'Photographie',
      chemin: '/explorer/categories/photographie',
    })
    expect(fil).toEqual([
      { libelle: 'Explorer', chemin: '/explorer', courant: false },
      { libelle: 'Création', chemin: '/explorer/categories/creation', courant: false },
      { libelle: 'Photographie', chemin: '/explorer/categories/photographie', courant: true },
    ])
  })

  it('le dernier élément du serveur est reconnu comme page courante, sans doublon', () => {
    const fil = construireFilExplorer({
      type: 'categorie',
      fil: [{ slug: 'creation', libelle: 'Création' }, { slug: 'photographie', libelle: 'Photographie' }],
      titre: 'Photographie',
      chemin: '/explorer/categories/photographie',
    })
    expect(fil.map((e) => e.libelle)).toEqual(['Explorer', 'Création', 'Photographie'])
    expect(fil.filter((e) => e.courant)).toHaveLength(1)
  })

  it('ville : le pays est le premier niveau, la ville le second', () => {
    const fil = construireFilExplorer({
      type: 'ville',
      fil: [{ slug: 'cm', libelle: 'Cameroun' }, { slug: 'douala', libelle: 'Douala' }],
      titre: 'Douala',
      chemin: '/explorer/lieux/cm/douala',
    })
    expect(fil.map((e) => e.chemin)).toEqual(['/explorer', '/explorer/lieux/cm', '/explorer/lieux/cm/douala'])
    expect(fil[2]?.courant).toBe(true)
  })
})

describe('JSON-LD', () => {
  const vitrines = [vitrine('ada'), vitrine('bob'), vitrine('chloe')]
  const fil = construireFilExplorer({ type: 'categorie', fil: [], titre: 'Photographie', chemin: '/explorer/categories/photographie' })
  const graphe = construireGrapheExplorer({
    siteUrl: SITE,
    chemin: '/explorer/categories/photographie',
    titre: 'Photographie : professionnels | jesuis.pro',
    description: 'Description.',
    vitrines,
    page: 1,
    fil,
  }) as Record<string, unknown>[]

  it('CollectionPage + ItemList cohérents avec la liste affichée, BreadcrumbList avec le fil visible', () => {
    const [page, filLd] = graphe
    expect(page?.['@type']).toBe('CollectionPage')
    const liste = page?.mainEntity as { itemListElement: { position: number, url: string, name: string }[], numberOfItems: number }
    expect(liste.numberOfItems).toBe(vitrines.length)
    expect(liste.itemListElement.map((i) => i.url)).toEqual(vitrines.map((v) => `https://jesuis.pro/${v.username}`))
    expect(liste.itemListElement.map((i) => i.name)).toEqual(vitrines.map((v) => v.nomAffiche))
    expect(liste.itemListElement.map((i) => i.position)).toEqual([1, 2, 3])
    expect(filLd?.['@type']).toBe('BreadcrumbList')
    const elements = filLd?.itemListElement as { name: string, item: string, position: number }[]
    expect(elements.map((e) => e.name)).toEqual(fil.map((e) => e.libelle))
    expect(elements.every((e) => e.item.startsWith('https://'))).toBe(true)
  })

  it('page 2 : les positions continuent après la page précédente', () => {
    const [page] = construireGrapheExplorer({ siteUrl: SITE, chemin: '/explorer/categories/x', titre: 't', description: 'd', vitrines, page: 2, fil }) as Record<string, unknown>[]
    const liste = page?.mainEntity as { itemListElement: { position: number }[] }
    expect(liste.itemListElement[0]?.position).toBe(EXPLORER_PAR_PAGE + 1)
  })

  it('jamais d’avis, de note ni de produit', () => {
    const texte = JSON.stringify(graphe)
    expect(texte).not.toMatch(/aggregateRating|"review"|Product|Offer/)
  })
})

describe('pagination', () => {
  it('aucune pagination pour une seule page', () => {
    expect(construirePaginationExplorer({ chemin: '/explorer/lieux/cm', page: 1, pages: 1 })).toBeNull()
  })

  it('liens ?page= (page 1 sans paramètre), précédent et suivant, page courante marquée', () => {
    const pagination = construirePaginationExplorer({ chemin: '/explorer/lieux/cm', page: 2, pages: 5 })
    expect(pagination?.precedent).toBe('/explorer/lieux/cm')
    expect(pagination?.suivant).toBe('/explorer/lieux/cm?page=3')
    expect(pagination?.liens.map((l) => l.numero)).toEqual([1, 2, 3, 4])
    expect(pagination?.liens.find((l) => l.courante)?.numero).toBe(2)
  })

  it('les filtres de recherche sont conservés dans les liens', () => {
    expect(hrefPageExplorer('/explorer/recherche', { q: 'plombier', categorie: undefined, ville: 'douala' }, 2))
      .toBe('/explorer/recherche?q=plombier&ville=douala&page=2')
  })
})

describe('adresses des listes', () => {
  it('catégories, villes et lieux', () => {
    expect(entreesCategories([{ slug: 'tech', libelle: 'Technologie', nombre: 4 }])).toEqual([{ libelle: 'Technologie', href: '/explorer/categories/tech', nombre: 4 }])
    expect(entreesVilles('CM', [{ slug: 'douala', libelle: 'Douala', nombre: 3 }])[0]?.href).toBe('/explorer/lieux/cm/douala')
    const lieux = entreesLieux([
      { pays: 'CM', ville: null, slug: 'cm', libelle: 'Cameroun', nombre: 9 },
      { pays: 'CM', ville: 'Douala', slug: 'douala', libelle: 'Douala', nombre: 6 },
    ])
    expect(lieux.map((l) => l.href)).toEqual(['/explorer/lieux/cm', '/explorer/lieux/cm/douala'])
  })
})

describe('paramètres d’adresse', () => {
  it('page : absente = 1, invalide ou hors bornes = null', () => {
    expect(pageDepuisQuery(undefined)).toBe(1)
    expect(pageDepuisQuery('3')).toBe(3)
    expect(pageDepuisQuery(['2', '5'])).toBe(2)
    for (const mauvaise of ['0', '-1', 'abc', '1.5', '21']) expect(pageDepuisQuery(mauvaise)).toBeNull()
  })
  it('recherche rognée, filtres limités aux slugs valides', () => {
    expect(termeRechercheExplorer('  plombier  ')).toBe('plombier')
    expect(termeRechercheExplorer(undefined)).toBe('')
    expect(filtreSlug('Douala')).toBe('douala')
    expect(filtreSlug('a b')).toBeUndefined()
    expect(filtreSlug('<script>')).toBeUndefined()
  })
})
