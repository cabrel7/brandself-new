// Données de démonstration d'Explorer : volumes, variété, et cohérence avec les images livrées (server/db/seed-images et ses crédits).
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { FUSEAUX_DEMO, PROFESSIONNELS_DEMO } from '../../server/db/seed-explorer-demo-donnees'
import { EXPLORER_SLUG_FORMAT } from '../../shared/explorer'

const DOSSIER = path.resolve(import.meta.dirname, '../../server/db/seed-images')
const DOSSIER_MIGRATIONS = path.resolve(import.meta.dirname, '../../server/db/migrations')
/** `('ville-fr-paris','FR','paris','Paris')` : les villes du référentiel, telles que les migrations les insèrent. */
const LIGNE_VILLE = /^\s*\('ville-[a-z]{2}-[^']+','([A-Z]{2})','([^']+)','([^']+)'\)/gm
const IMAGE_MAX_OCTETS = 120 * 1024
const DOSSIER_MAX_OCTETS = 9.5 * 1024 * 1024
const MIN_PAR_LISTE = 3
const MAX_PAR_LISTE = 6
const PART_DEVIS_MAX = 0.25
/** Mini-largeur et mini-hauteur : en dessous, une carte serait floue. */
const COTE_MIN = 560

/** `| fichier | auteur | https://… | licence |` (le tableau des licences, au-dessus, n'a pas d'URL en troisième colonne). */
const LIGNE_CREDIT = /^\| [^|]+ \| [^|]+ \| https:\/\//

const fichiers = readdirSync(DOSSIER).filter((f) => f.endsWith('.webp')).map((f) => f.slice(0, -'.webp'.length))
const services = PROFESSIONNELS_DEMO.flatMap((p) => p.services)
const imagesDe = (p: (typeof PROFESSIONNELS_DEMO)[number]) => [p.photo, ...p.services.map((s) => s.image), ...p.realisations.map((r) => r.image)]

function doublons(valeurs: readonly string[]): string[] {
  return valeurs.filter((v, i) => valeurs.indexOf(v) !== i)
}

describe('vitrines de démonstration : volumes et variété', () => {
  it('should hold about 45 vitrines, with unique ids and names', () => {
    expect(PROFESSIONNELS_DEMO.length).toBeGreaterThanOrEqual(44)
    expect(doublons(PROFESSIONNELS_DEMO.map((p) => p.id))).toEqual([])
    expect(doublons(PROFESSIONNELS_DEMO.map((p) => `${p.prenom} ${p.nom}`))).toEqual([])
  })

  it('should cover the 7 countries with at least 2 cities each', () => {
    for (const pays of Object.keys(FUSEAUX_DEMO)) {
      const villes = new Set(PROFESSIONNELS_DEMO.filter((p) => p.pays === pays).map((p) => p.villeSlug))
      expect(villes.size, pays).toBeGreaterThanOrEqual(2)
    }
    expect(Object.keys(FUSEAUX_DEMO).sort()).toEqual(['BJ', 'CG', 'CI', 'CM', 'FR', 'GA', 'SN'])
  })

  it.each(PROFESSIONNELS_DEMO.map((p) => [p.id, p] as const))('should give %s 3 to 6 described services and 3 to 6 realisations', (_id, p) => {
    for (const liste of [p.services, p.realisations]) {
      expect(liste.length).toBeGreaterThanOrEqual(MIN_PAR_LISTE)
      expect(liste.length).toBeLessThanOrEqual(MAX_PAR_LISTE)
      expect(doublons(liste.map((e) => e.cle))).toEqual([])
      expect(liste.every((e) => EXPLORER_SLUG_FORMAT.test(e.cle))).toBe(true)
    }
    expect(p.accroche.length).toBeGreaterThan(30)
    expect(p.services.every((s) => s.titre.length > 5 && s.description.length > 15)).toBe(true)
  })

  it('should keep « sur devis » for a minority of services', () => {
    expect(services.filter((s) => s.prix === null).length / services.length).toBeLessThanOrEqual(PART_DEVIS_MAX)
    expect(services.every((s) => s.prix === null || Number.isInteger(s.prix))).toBe(true)
  })

  it('should only use cities inserted by the migrations, under their exact name', () => {
    const migrations = readdirSync(DOSSIER_MIGRATIONS).filter((f) => f.endsWith('.sql')).map((f) => readFileSync(path.join(DOSSIER_MIGRATIONS, f), 'utf8')).join('\n')
    const referentiel = new Set([...migrations.matchAll(LIGNE_VILLE)].map(([, pays, slug, libelle]) => `${pays}/${slug}/${libelle}`))
    expect(PROFESSIONNELS_DEMO.map((p) => `${p.pays}/${p.villeSlug}/${p.ville}`).filter((v) => !referentiel.has(v))).toEqual([])
  })
})

describe('vitrines de démonstration : images', () => {
  it('should use only existing files, and leave none unused', () => {
    const utilisees = new Set(PROFESSIONNELS_DEMO.flatMap(imagesDe))
    expect([...utilisees].filter((i) => !fichiers.includes(i))).toEqual([])
    expect(fichiers.filter((f) => !utilisees.has(f))).toEqual([])
  })

  it('should never show the same photo in two vitrines, nor twice in one row of a vitrine', () => {
    expect(doublons(PROFESSIONNELS_DEMO.flatMap((p) => [...new Set(imagesDe(p))]))).toEqual([])
    for (const p of PROFESSIONNELS_DEMO) {
      expect(doublons([p.photo, ...p.services.map((s) => s.image)]), `${p.id} services`).toEqual([])
      expect(doublons([p.photo, ...p.realisations.map((r) => r.image)]), `${p.id} réalisations`).toEqual([])
    }
  })

  it('should stay light: 120 KB per image at most, folder bounded', () => {
    const tailles = fichiers.map((f) => ({ f, octets: statSync(path.join(DOSSIER, `${f}.webp`)).size }))
    expect(tailles.filter((t) => t.octets > IMAGE_MAX_OCTETS)).toEqual([])
    expect(tailles.reduce((n, t) => n + t.octets, 0)).toBeLessThanOrEqual(DOSSIER_MAX_OCTETS)
  })

  it('should be real WebP files, large enough, in varied ratios', async () => {
    const ratios = new Set<string>()
    for (const f of fichiers) {
      const meta = await sharp(path.join(DOSSIER, `${f}.webp`)).metadata()
      expect(meta.format, f).toBe('webp')
      expect(Math.min(meta.width, meta.height), f).toBeGreaterThanOrEqual(COTE_MIN)
      ratios.add((meta.width / meta.height).toFixed(1))
    }
    expect(ratios.size).toBeGreaterThanOrEqual(4)
  })

  it('should credit every file with its author, source URL and licence', () => {
    const lignes = readFileSync(path.join(DOSSIER, 'CREDITS.md'), 'utf8').split('\n').filter((l) => LIGNE_CREDIT.test(l))
    const credites = new Map(lignes.map((l) => {
      const [, fichier = '', auteur = '', source = '', licence = ''] = l.split('|').map((c) => c.trim())
      return [fichier, { auteur, source, licence }] as const
    }))
    expect([...credites.keys()].sort()).toEqual([...fichiers].sort())
    for (const [fichier, credit] of credites) {
      expect(credit.auteur, fichier).not.toBe('')
      expect(credit.source, fichier).toMatch(/^https:\/\/(www\.pexels\.com|commons\.wikimedia\.org)\//)
      expect(credit.licence, fichier).toMatch(/^(Pexels|CC0|CC BY(-SA)? \d\.\d|Domaine public)/)
    }
  })
})
