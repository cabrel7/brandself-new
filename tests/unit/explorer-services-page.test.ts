// Page Services d'Explorer : filtres (facettes), composition ; lecture partagée ; pages Professionnels et Réalisations, saisie de recherche (fonctions pures).
import { describe, expect, it, vi } from 'vitest'
import type { CarteServiceExplorerDTO, FacettesServicesExplorerDTO, FicheProfessionnelExplorerDTO, RealisationExplorerDTO } from '../../shared/dto/explorer'
import { demandeProfessionnels, demandeRealisations, demandeServices } from '../../app/composables/useExplorer'
import { dureeLisible, prixAffiche } from '../../app/utils/explorer-budget'
import { choixDepuisFacettes, filtresRetirables, optionsAffichees, paramsLieu, titreFiltre } from '../../app/utils/explorer-filtres'
import { composerProfessionnels, estTriProfessionnels, grouperProfessionnels, hrefProfessionnels, idGroupe, sommaireDomaines } from '../../app/utils/explorer-professionnels'
import { composerMur, formatImage } from '../../app/utils/explorer-realisations'
import { partager } from '../../app/utils/explorer-rassembler'
import { FORMES_RAYON, composerCouverture, hrefPlancheServices, hrefServicesFiltres, listesServices } from '../../app/utils/explorer-services'
import { domainesProches, lieuCherche, lieuDetecte, titreRecherche } from '../../app/utils/explorer-liste'

const IMAGE = { id: 'm', url: '/m', srcset: '', largeur: 10, hauteur: 10 }
type Lieu = readonly [pays: string, slug: string | null, ville: string]
const DOUALA: Lieu = ['CM', 'douala', 'Douala']
const PARIS: Lieu = ['FR', 'paris', 'Paris']

function service(slug: string, domaine: string | null, lieu: Lieu, prix: number | 'gratuit' | 'devis', devise = 'XAF', image: typeof IMAGE | null = IMAGE): CarteServiceExplorerDTO {
  const payant = typeof prix === 'number'
  return {
    slug, titre: slug, inclus: [], dureeMin: 60, tarif: payant ? 'payant' : prix, prixMontant: payant ? prix : null, prixDevise: payant ? devise : null, image,
    vitrine: { username: `pro-${slug}`, nomAffiche: slug, metier: 'Métier', ville: lieu[2], pays: lieu[0], villeSlug: lieu[1] },
    domaine: domaine === null ? null : { slug: domaine, libelle: domaine.toUpperCase() },
  }
}

const slugs = (liste: readonly CarteServiceExplorerDTO[]): string[] => liste.map((s) => s.slug)

const FACETTES: FacettesServicesExplorerDTO = {
  domaines: [{ slug: 'sante', libelle: 'Santé', nombre: 2 }, { slug: 'mode', libelle: 'Mode', nombre: 0 }],
  lieux: [
    { pays: 'CM', ville: null, slug: 'cm', libelle: 'Cameroun', nombre: 3 }, { pays: 'FR', ville: null, slug: 'fr', libelle: 'France', nombre: 1 },
    { pays: 'FR', ville: 'paris', slug: 'paris', libelle: 'Paris', nombre: 1 }, { pays: 'CM', ville: 'douala', slug: 'douala', libelle: 'Douala', nombre: 0 },
  ],
  tranches: [{ cle: 'moins-25000', nombre: 1 }, { cle: '25000-100000', nombre: 0 }, { cle: 'plus-100000', nombre: 0 }],
}

describe('filtres : les choix et leurs nombres viennent des facettes de l’API', () => {
  it('domaines dans l’ordre de l’API, chaque pays suivi de ses villes, nombres (0 compris) inchangés', () => {
    const choix = choixDepuisFacettes(FACETTES)
    expect(choix.domaines.map((c) => [c.valeur, c.nombre])).toEqual([['sante', 2], ['mode', 0]])
    expect(choix.lieux.map((c) => [c.valeur, c.libelle, c.nombre, c.ville])).toEqual([
      ['cm', 'Cameroun', 3, false], ['cm-douala', 'Douala', 0, true], ['fr', 'France', 1, false], ['fr-paris', 'Paris', 1, true],
    ])
  })
  it('le budget disparaît quand toutes ses tranches sont à 0, sauf s’il est déjà choisi', () => {
    const vides = { ...FACETTES, tranches: FACETTES.tranches.map((t) => ({ ...t, nombre: 0 })) }
    expect(listesServices(FACETTES, {}).map((l) => l.nom)).toEqual(['domaine', 'lieu', 'tranche'])
    expect(listesServices(vides, { lieu: 'fr' }).map((l) => l.nom)).toEqual(['domaine', 'lieu'])
    expect(listesServices(vides, { lieu: 'fr', tranche: 'moins-25000' }).at(-1)?.actuel).toBe('moins-25000')
  })
  it('un lieu d’adresse devient pays et ville ; ce qui n’est pas un lieu est ignoré', () => {
    expect(paramsLieu('cm')).toEqual({ pays: 'cm' })
    expect(paramsLieu('sn-saint-louis')).toEqual({ pays: 'sn', ville: 'saint-louis' })
    expect(paramsLieu(undefined)).toEqual({})
    for (const faux of ['douala', 'c', 'cm-', 'cm--x', 'cmr-douala']) expect(paramsLieu(faux), faux).toBeNull()
  })
  it('une valeur d’adresse absente des choix reste visible et choisie, même quand l’API n’a donné aucun choix', () => {
    const options = [{ valeur: 'sante', libelle: 'Santé', nombre: 2 }]
    expect(optionsAffichees({ actuel: undefined, options })).toEqual(options)
    expect(optionsAffichees({ actuel: 'sante', options })).toEqual(options)
    expect(optionsAffichees({ actuel: 'mode-couture', options }).map((o) => [o.valeur, o.libelle])).toEqual([['mode-couture', 'mode couture'], ['sante', 'Santé']])
    expect(optionsAffichees({ actuel: 'sante', options: [] }).map((o) => o.valeur)).toEqual(['sante'])
  })
  it('requête envoyée à l’API : jamais `lieu`, jamais de terme vide', () => {
    expect(demandeServices({ domaine: 'sante', lieu: 'cm-douala', tranche: 'moins-25000' })).toEqual({ chemin: '/api/explorer/services', query: { tri: 'prix-asc', tranche: 'moins-25000', domaine: 'sante', pays: 'cm', ville: 'douala' } })
    expect(demandeProfessionnels({}, 'domaine').query).toEqual({ tri: 'domaine', q: undefined, domaine: undefined })
    expect(demandeRealisations({ lieu: 'fr' })).toEqual({ chemin: '/api/explorer/realisations', query: { domaine: undefined, pays: 'fr' } })
  })
  it('titre, adresses et filtres retirables', () => {
    const choix = choixDepuisFacettes(FACETTES)
    expect(titreFiltre({ domaine: 'sante', lieu: 'cm-douala' }, choix, 'Les services')).toBe('Santé à Douala')
    expect(titreFiltre({ lieu: 'cm' }, choix, 'Les services')).toBe('Les services au Cameroun')
    expect(titreFiltre({}, choix, 'Les services')).toBe('Les services')
    expect(hrefServicesFiltres({ domaine: 'sante', lieu: 'cm' }, 2)).toBe('/explorer/services?domaine=sante&lieu=cm&page=2')
    expect(hrefServicesFiltres({})).toBe('/explorer/services')
    expect(hrefPlancheServices({}, 2)).toBe('/explorer/services?vue=tout&page=2')
    expect(hrefPlancheServices({ lieu: 'cm' })).toBe('/explorer/services?lieu=cm')
    expect(filtresRetirables({ domaine: 'sante', lieu: 'cm' }, choix, hrefPlancheServices)).toEqual([
      { libelle: 'Santé', href: '/explorer/services?lieu=cm' }, { libelle: 'au Cameroun', href: '/explorer/services?domaine=sante' },
    ])
  })
})

describe('composerCouverture', () => {
  const rayon = (slug: string, services: CarteServiceExplorerDTO[]) => ({ slug, libelle: slug, nombre: services.length, services })
  const jour = (n: number): Date => new Date(n * 86_400_000)
  const LETTRES = 'abcdefghijklm'.split('')
  const treize = LETTRES.map((l) => rayon(l, [service(`${l}1`, l, DOUALA, 1), service(`${l}2`, l, PARIS, 'gratuit')]))
  const domaines = LETTRES.map((slug) => ({ slug, libelle: slug, nombre: 2 }))
  const gratuits = [treize[0]!.services[1]!, treize[5]!.services[1]!]

  it('quatre rayons au plus, un même service jamais deux fois, chaque domaine absent des rayons est dans l’index', () => {
    for (let n = 0; n < 30; n += 1) {
      const c = composerCouverture({ rayons: treize, gratuits, domaines }, jour(n))
      const montres = [...slugs(c.une ? [c.une] : []), ...c.rayons.flatMap((r) => slugs(r.services)), ...slugs(c.gratuits)]
      expect(new Set(montres).size, `jour ${n}`).toBe(montres.length)
      expect(c.rayons).toHaveLength(FORMES_RAYON.length)
      expect([...c.rayons, ...c.autres].map((d) => d.slug).sort()).toEqual(LETTRES)
      expect(c.rayons.map((r) => r.slug)).not.toContain(c.une?.domaine?.slug)
    }
  })
  it('la rotation quotidienne fait passer tous les domaines', () => {
    const vus = new Set(Array.from({ length: 13 }, (_, n) => composerCouverture({ rayons: treize, gratuits, domaines }, jour(n)).rayons.map((r) => r.slug)).flat())
    expect([...vus].sort()).toEqual(LETTRES)
  })
  it('le service du jour est illustré ; un rayon vidé disparaît (jamais un titre sans contenu)', () => {
    const rayons = [rayon('x', [service('sans', 'x', DOUALA, 1, 'XAF', null)]), rayon('y', [service('y1', 'y', DOUALA, 1), service('y2', 'y', DOUALA, 1)]), rayon('z', [service('z1', 'z', DOUALA, 1)])]
    const jours = [0, 1].map((n) => composerCouverture({ rayons, gratuits: [], domaines: [] }, jour(n)))
    expect(jours.map((c) => c.une?.slug)).toEqual(['y1', 'z1'])
    expect(jours[1]?.rayons.map((r) => r.slug).sort()).toEqual(['x', 'y'])
  })
  it('sans rayon : ni une ni rayons', () => {
    expect(composerCouverture({ rayons: [], gratuits: [], domaines: [] }, jour(0))).toEqual({ une: null, rayons: [], gratuits: [], autres: [] })
  })
  it('les quatre mises en page sont différentes', () => {
    expect(new Set(FORMES_RAYON).size).toBe(4)
  })
})

describe('durée et prix lisibles', () => {
  it.each([[null, null], [45, '45 min'], [60, '1 h'], [90, '1 h 30'], [65, '1 h 05'], [600, '10 h']])('%s → %s', (minutes, texte) => {
    expect(dureeLisible(minutes)).toBe(texte)
  })
  it('les centimes ne s’affichent que s’il y en a', () => {
    const nombre = (prixMontant: number) => prixAffiche({ tarif: 'payant', prixMontant, prixDevise: 'EUR' })?.nombre
    expect(nombre(3_000)).toBe('30')
    expect(nombre(3_050)).toBe('30,50')
  })
})

describe('partager', () => {
  it('partage une lecture pendant sa durée, relit après, et ne garde jamais un échec', async () => {
    const lire = vi.fn(async () => 'ok')
    await partager('cle-a', 100, lire, 0)
    await partager('cle-a', 100, lire, 99)
    expect(lire).toHaveBeenCalledTimes(1)
    await partager('cle-a', 100, lire, 100)
    expect(lire).toHaveBeenCalledTimes(2)
    const echec = vi.fn(async () => { throw new Error('non') })
    await expect(partager('cle-b', 100, echec, 0)).rejects.toThrow('non')
    await expect(partager('cle-b', 100, echec, 1)).rejects.toThrow('non')
    expect(echec).toHaveBeenCalledTimes(2)
  })
})

describe('composerProfessionnels : le rythme ne repart jamais à zéro', () => {
  const groupe = (cle: string, n = 1) => ({ cle, titre: cle, vitrines: Array.from({ length: n }, (_, i) => ({ username: `${cle}${i}` }) as FicheProfessionnelExplorerDTO) })
  it('groupes d’une personne : rangées de 1, 2, 3 ; la fiche large alterne gauche et droite', () => {
    const passages = composerProfessionnels('abcdefghijklm'.split('').map((c) => groupe(c)))
    const rangees = passages.flatMap((p) => (p.type === 'reunis' ? [p.rangee] : p.rangees))
    expect(rangees.map((r) => r.forme)).toEqual(['large', 'duo', 'trio', 'large', 'duo', 'trio', 'large'])
    expect(rangees.filter((r) => r.forme === 'large').map((r) => r.inverse)).toEqual([false, true, false])
  })
  it('un groupe de plusieurs personnes garde son titre, personne n’est perdu ni répété', () => {
    const passages = composerProfessionnels([groupe('a'), groupe('b', 4), groupe('c'), groupe('d')])
    expect(passages.map((p) => p.type)).toEqual(['reunis', 'groupe', 'reunis', 'reunis'])
    const noms = passages.flatMap((p) => (p.type === 'reunis' ? p.rangee.elements.flatMap((g) => g.vitrines) : p.rangees.flatMap((r) => r.elements))).map((v) => v.username)
    expect(noms).toEqual(['a0', 'b0', 'b1', 'b2', 'b3', 'c0', 'd0'])
  })
})

describe('lieuCherche : un filtre actif est toujours nommé', () => {
  const LIEUX = [{ pays: 'CI', ville: null, slug: 'ci', libelle: 'Côte d’Ivoire', nombre: 1 }, { pays: 'CI', ville: 'abidjan', slug: 'abidjan', libelle: 'Abidjan', nombre: 1 }]
  it('ville, pays, ville inconnue, aucun', () => {
    expect(lieuCherche(LIEUX, undefined, 'abidjan')).toEqual({ libelle: 'Abidjan', formule: 'à Abidjan' })
    expect(lieuCherche(LIEUX, 'ci', undefined)?.formule).toMatch(/^en Côte/)
    expect(lieuCherche(LIEUX, undefined, 'ville-inconnue')?.formule).toBe('à ville inconnue')
    expect(lieuCherche(LIEUX, undefined, undefined)).toBeNull()
  })
})

describe('page Professionnels : par domaine', () => {
  const fiche = (username: string, metier: string, domaine: string | null) => ({ username, metier, ville: 'Douala', domaine: domaine === null ? null : { slug: domaine, libelle: domaine.toUpperCase() } }) as FicheProfessionnelExplorerDTO
  const lignes = [fiche('a', 'Développeur web', 'numerique'), fiche('b', 'Développeuse web', 'numerique'), fiche('c', 'Traducteur', null)].map((vitrine) => ({ vitrine, groupe: vitrine.domaine?.slug ?? null }))
  const groupes = grouperProfessionnels(lignes, 'domaine')

  it('le titre est le libellé du domaine, jamais le slug ; les métiers non rattachés ont le leur', () => {
    expect(groupes.map((g) => [g.titre, g.vitrines.length])).toEqual([['NUMERIQUE', 2], ['Autres métiers', 1]])
    expect(groupes.map((g, rang) => idGroupe('domaine', g, rang))).toEqual(['groupe-numerique', 'groupe-autres'])
  })
  it('le sommaire mène à l’ancre d’un domaine déjà affiché, sinon à sa liste filtrée ; un domaine sans personne n’y est pas', () => {
    const domaines = [{ slug: 'numerique', libelle: 'Numérique', nombre: 2 }, { slug: 'mode', libelle: 'Mode', nombre: 1 }, { slug: 'droit', libelle: 'Droit', nombre: 0 }]
    expect(sommaireDomaines(domaines, groupes, { lieu: 'cm' }).map((e) => [e.libelle, e.href])).toEqual([
      ['Numérique', '#groupe-numerique'], ['Mode', '/explorer/professionnels?domaine=mode&lieu=cm'], ['Autres métiers', '#groupe-autres'],
    ])
  })
  it('trois vues ; la vue par défaut n’a pas de paramètre', () => {
    expect(['domaine', 'ville', 'nom', 'metier', 'x'].map(estTriProfessionnels)).toEqual([true, true, true, false, false])
    expect(hrefProfessionnels({}, 'domaine')).toBe('/explorer/professionnels')
    expect(hrefProfessionnels({ q: 'awa' }, 'ville', 2)).toBe('/explorer/professionnels?q=awa&tri=ville&page=2')
  })
})

describe('recherche : titre, lieu reconnu, domaines proches', () => {
  const abidjan = { libelle: 'Abidjan', formule: 'à Abidjan' }
  const faite = { terme: 'plombier', lieu: null, proches: false, sansResultat: false }
  it.each([
    [faite, 'Résultats pour «\u00a0plombier\u00a0»'],
    [{ ...faite, lieu: abidjan }, 'Résultats pour «\u00a0plombier\u00a0» à Abidjan'],
    [{ ...faite, terme: '', lieu: abidjan }, 'Professionnels à Abidjan'],
    [{ ...faite, terme: 'robe de mariée', proches: true }, 'Résultats proches pour «\u00a0robe de mariée\u00a0»'],
    [{ ...faite, terme: 'massage', sansResultat: true }, 'Aucun résultat pour «\u00a0massage\u00a0»'],
  ])('%o donne « %s »', (recherche, attendu) => {
    expect(titreRecherche(recherche)).toBe(attendu)
  })
  it('jamais le domaine cherché (genre, pluriel et accents ignorés) ni celui qui filtre déjà', () => {
    const categories = [{ slug: 'photographe', libelle: 'Photographe' }, { slug: 'videaste', libelle: 'Vidéaste' }, { slug: 'graphiste', libelle: 'Graphiste' }]
    expect(domainesProches(categories, 'photographes', undefined).map((c) => c.slug)).toEqual(['videaste', 'graphiste'])
    expect(domainesProches(categories, 'Videaste', 'graphiste').map((c) => c.slug)).toEqual(['photographe'])
    expect(domainesProches(categories.slice(0, 1), 'photographe', undefined)).toEqual([])
  })
  it('une ville, un pays, rien', () => {
    expect(lieuDetecte({ ville: { slug: 'abidjan', libelle: 'Abidjan', pays: 'CI' } })).toEqual({ libelle: 'Abidjan', formule: 'à Abidjan' })
    expect(lieuDetecte({ pays: { code: 'BE', libelle: 'Belgique' } })).toEqual({ libelle: 'Belgique', formule: 'en Belgique' })
    expect(lieuDetecte({})).toBeNull()
  })
})

describe('mur des réalisations', () => {
  const image = (n: number, largeur: number, hauteur: number) => ({ slug: `r${n}`, image: { id: `${n}`, url: '/m', srcset: '', largeur, hauteur } }) as RealisationExplorerDTO
  const liste = (nombre: number) => Array.from({ length: nombre }, (_, n) => (n % 3 === 0 ? image(n, 600, 800) : image(n, 1500, 1000)))
  const toutes = (mur: ReturnType<typeof composerMur>) => mur.flatMap((t) => [...(t.grande ? [t.grande] : []), ...t.rangees.flat()])

  it.each([0, 1, 2, 3, 4, 9, 10, 11, 24, 25, 149])('%i images : aucune perdue ni répétée, jamais une rangée d’une seule quand il y en a d’autres', (nombre) => {
    const mur = composerMur(liste(nombre))
    expect(toutes(mur).map((r) => r.slug).sort()).toEqual(liste(nombre).map((r) => r.slug).sort())
    for (const { grande, rangees } of mur) for (const rangee of rangees) expect(rangee.length >= 2 || (grande === null && rangees.length === 1)).toBe(true)
  })
  it('la pièce maîtresse est une image large, à gauche puis à droite', () => {
    const mur = composerMur(liste(24))
    expect(mur.map((t) => t.inverse)).toEqual([false, true, false])
    for (const { grande } of mur) expect(grande && formatImage(grande)).toBeGreaterThan(1)
  })
  it('la suite qui se charge ne déplace pas ce qui est déjà affiché', () => {
    expect(composerMur(liste(48)).slice(0, 3)).toEqual(composerMur(liste(24)))
  })
})
