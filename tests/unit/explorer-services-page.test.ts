// Page Services d'Explorer : filtres, choix désactivés, composition ; lecture groupée des pages ; rythme de la page Professionnels (fonctions pures).
import { describe, expect, it, vi } from 'vitest'
import type { CarteServiceExplorerDTO, FicheProfessionnelExplorerDTO } from '../../shared/dto/explorer'
import { dureeLisible, grouperServices, prixAffiche } from '../../app/utils/explorer-budget'
import { composerProfessionnels } from '../../app/utils/explorer-professionnels'
import { partager, rassemblerPages } from '../../app/utils/explorer-rassembler'
import { choixServices, composerCouverture, filtrerServices, formeRayon, hrefServicesFiltres, titreServicesFiltres } from '../../app/utils/explorer-services'
import { lieuCherche } from '../../app/utils/explorer-liste'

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

const SERVICES = [
  service('a', 'sante', DOUALA, 5_000), service('b', 'sante', PARIS, 90_000, 'EUR'), service('c', 'mode', DOUALA, 150_000),
  service('d', null, ['CM', null, 'Edéa'], 'gratuit'), service('e', 'mode', PARIS, 'devis'),
]
const slugs = (liste: readonly CarteServiceExplorerDTO[]): string[] => liste.map((s) => s.slug)

describe('filtrerServices', () => {
  it('par domaine, pays, ville et tranche, seuls ou réunis', () => {
    expect(slugs(filtrerServices(SERVICES, {}))).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(slugs(filtrerServices(SERVICES, { domaine: 'sante' }))).toEqual(['a', 'b'])
    expect(slugs(filtrerServices(SERVICES, { lieu: 'cm' }))).toEqual(['a', 'c', 'd'])
    expect(slugs(filtrerServices(SERVICES, { lieu: 'cm-douala' }))).toEqual(['a', 'c'])
    expect(slugs(filtrerServices(SERVICES, { lieu: 'cm-douala', domaine: 'mode' }))).toEqual(['c'])
  })
  it('un prix en euros (en centimes) n’entre jamais dans une tranche en francs', () => {
    expect(slugs(filtrerServices(SERVICES, { tranche: '25000-100000' }))).toEqual([])
    expect(grouperServices(SERVICES).map((g) => g.titre)).toEqual(['Moins de 25 000', 'En euros ou en dollars', 'Plus de 100 000', 'Gratuit ou sur devis'])
  })
})

describe('choixServices : une impasse a le nombre 0', () => {
  it('chaque nombre tient compte des AUTRES filtres, pas du sien', () => {
    const choix = choixServices(SERVICES, { domaine: 'sante' })
    expect(Object.fromEntries(choix.domaines.map((c) => [c.valeur, c.nombre]))).toEqual({ mode: 2, sante: 2 })
    expect(Object.fromEntries(choix.tranches.map((c) => [c.valeur, c.nombre]))).toEqual({ 'moins-25000': 1, '25000-100000': 0, 'plus-100000': 0 })
    expect(choix.lieux.map((c) => [c.valeur, c.libelle, c.nombre, c.ville])).toEqual([
      ['cm', 'Cameroun', 1, false], ['cm-douala', 'Douala', 1, true], ['fr', 'France', 1, false], ['fr-paris', 'Paris', 1, true],
    ])
  })
  it('titre et adresse d’une page filtrée', () => {
    const choix = choixServices(SERVICES, {})
    expect(titreServicesFiltres({ domaine: 'sante', lieu: 'cm-douala' }, choix)).toBe('SANTE à Douala')
    expect(titreServicesFiltres({ lieu: 'cm' }, choix)).toBe('Les services au Cameroun')
    expect(titreServicesFiltres({ tranche: 'moins-25000' }, choix)).toBe('Les services')
    expect(hrefServicesFiltres({ domaine: 'sante', lieu: 'cm' }, 2)).toBe('/explorer/services?domaine=sante&lieu=cm&page=2')
    expect(hrefServicesFiltres({})).toBe('/explorer/services')
  })
})

describe('composerCouverture', () => {
  const rayon = (slug: string, services: CarteServiceExplorerDTO[]) => ({ slug, libelle: slug, nombre: services.length, services })
  it('le service du jour est illustré et retiré de son rayon ; le choix change avec le jour', () => {
    const rayons = [rayon('x', [service('sans', 'x', DOUALA, 1, 'XAF', null)]), rayon('y', [service('y1', 'y', DOUALA, 1), service('y2', 'y', DOUALA, 1)]), rayon('z', [service('z1', 'z', DOUALA, 1)])]
    const jours = [0, 1].map((n) => composerCouverture(rayons, new Date(n * 86_400_000)))
    expect(jours.map((c) => c.une?.slug)).toEqual(['y1', 'z1'])
    for (const { une, rayons: restants } of jours) expect(restants.flatMap((r) => slugs(r.services))).not.toContain(une?.slug)
    // Un rayon vidé par la une disparaît (jamais un titre sans contenu).
    expect(jours[1]?.rayons.map((r) => r.slug)).toEqual(['x', 'y'])
  })
  it('sans rayon illustré, pas de une', () => {
    expect(composerCouverture([], new Date(0))).toEqual({ une: null, rayons: [] })
  })
  it('deux rayons voisins n’ont jamais la même mise en page', () => {
    for (let i = 0; i < 20; i += 1) expect(formeRayon(i)).not.toBe(formeRayon(i + 1))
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

describe('rassembler et partager', () => {
  it('lit toutes les pages, dans l’ordre', async () => {
    const lire = vi.fn(async (page: number) => ({ items: [page * 10, page * 10 + 1], pages: 3 }))
    expect(await rassemblerPages(lire)).toEqual([10, 11, 20, 21, 30, 31])
    expect(lire).toHaveBeenCalledTimes(3)
  })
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
