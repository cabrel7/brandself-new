import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { EXPLORER_TYPES_EMAIL, normaliserTerme } from '../../shared/explorer'
import { METIERS_SUGGERES } from '../../shared/onboarding'
import { db } from '../../server/utils/db'
import { erreurPostgres, rejet } from './support/erreurs'

// Explorer v1, migration 0039 : le schéma, éprouvé par des écritures RÉELLES sur la base de test (migration jouée par le globalSetup).
// Chaque test qui ÉCRIT s'exécute dans une transaction TOUJOURS annulée ; un refus attendu s'exécute dans un point de sauvegarde
// pour que la transaction survive. Les catalogues (taxonomie, villes) sont GLOBAUX : le nettoyage de setup.ts ne les touche pas.
// Le rejeu, le retour arrière et la remontée sont dans explorer-schema-migration.test.ts.

const MIGRATIONS_DIR = path.resolve(import.meta.dirname, '../../server/db/migrations')
const MARQUEUR_RUPTURE = '@@RUPTURE@@'
const CHECK_VIOLATION = '23514'
const FOREIGN_KEY_VIOLATION = '23503'
/** ON DELETE RESTRICT (et non NO ACTION) : SQLSTATE 23001, pas 23503. */
const RESTRICT_VIOLATION = '23001'
const UNIQUE_VIOLATION = '23505'
const GENERATED_ALWAYS = '428C9'

const TYPES_0037 = [
  'reservation_professionnel_nouvelle', 'reservation_visiteur_recue', 'reservation_visiteur_confirmee', 'reservation_visiteur_annulee',
  'reservation_visiteur_refusee', 'demande_professionnel_nouvelle', 'demande_visiteur_recue', 'message_professionnel_nouvelle',
  'reservation_visiteur_rappel', 'utilisateur_resume_hebdo', 'utilisateur_rappel_journee', 'abonnement_rappel', 'paiement_confirme',
  'utilisateur_suspendu', 'utilisateur_reactive', 'utilisateur_jours_offerts', 'utilisateur_depubliee',
  'abonnement_essai_services', 'abonnement_essai_statistiques', 'abonnement_essai_constat', 'abonnement_grace_rappel', 'abonnement_constat',
]
const SOURCES_0038 = [
  'direct', 'interne', 'google', 'bing', 'duckduckgo', 'yahoo', 'facebook', 'instagram', 'linkedin', 'twitter', 'x', 'youtube',
  'tiktok', 'whatsapp', 'telegram', 'pinterest', 'reddit', 'autre',
]
const PAYS_OUVERTS = ['BJ', 'CG', 'CI', 'CM', 'FR', 'GA', 'SN']
const DOMAINES = [
  'Santé', 'Bien-être et beauté', 'Droit et justice', 'Finance et comptabilité', 'Conseil et management',
  'Coaching et développement personnel', 'Formation et enseignement', 'Technologie et numérique',
  'Création, design et communication', 'Photo, vidéo et événementiel', 'Bâtiment, architecture et immobilier',
  'Artisanat et services à domicile', 'Mode et couture',
]

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
class AnnulationVolontaire extends Error {}

async function dansTransactionAnnulee(corps: (tx: Tx) => Promise<void>): Promise<void> {
  const erreur = await rejet(db.transaction(async (tx) => {
    await corps(tx)
    throw new AnnulationVolontaire('annulation volontaire de la transaction de test')
  }))
  // Une assertion ou une écriture en échec DANS la transaction doit remonter telle quelle (jamais masquée par l'annulation).
  if (!(erreur.brute instanceof AnnulationVolontaire)) throw erreur.brute
}

interface Refus { sqlstate: string | undefined, contrainte: string | undefined, message: string }

/** Joue une écriture qui doit échouer dans un point de sauvegarde, pour que la transaction survive. */
async function refus(tx: Tx, requete: SQL): Promise<Refus> {
  await tx.execute(sql`SAVEPOINT avant_refus`)
  const erreur = await rejet(tx.execute(requete))
  await tx.execute(sql`ROLLBACK TO SAVEPOINT avant_refus`)
  const cause = (erreur.brute as { cause?: { message?: unknown } } | null)?.cause
  const { sqlstate, contrainte } = erreurPostgres(erreur.brute)
  return { sqlstate, contrainte, message: typeof cause?.message === 'string' ? cause.message : erreur.message }
}

function instructionsUp(): string[] {
  const fichiers = readdirSync(MIGRATIONS_DIR).filter((f) => f.startsWith('0039_') && f.endsWith('.sql'))
  const texte = readFileSync(path.join(MIGRATIONS_DIR, fichiers[0]!), 'utf-8')
  return texte
    .slice(0, texte.indexOf('-- ROLLBACK'))
    .replaceAll('--> statement-breakpoint', `\n${MARQUEUR_RUPTURE}\n`)
    .split('\n').filter((ligne) => !ligne.trimStart().startsWith('--')).join('\n')
    .split(MARQUEUR_RUPTURE).map((i) => i.trim().replace(/;$/, '')).filter((i) => i !== '')
}

// --- Écritures de test (SQL paramétré, jamais concaténé) ---

function insererCategorie(id: string, parent: string | null, niveau: number, parentNiveau: number | null, slug: string, extra: { libelle?: string, ordre?: number, description?: string | null } = {}): SQL {
  return sql`INSERT INTO explorer_categories (id, parent_id, niveau, parent_niveau, slug, libelle, ordre, description)
    VALUES (${id}, ${parent}, ${niveau}, ${parentNiveau}, ${slug}, ${extra.libelle ?? 'Libellé de test'}, ${extra.ordre ?? 0}, ${extra.description ?? null})`
}

async function creerVitrine(tx: Tx, id: string, options: { prenom?: string, nom?: string, metier?: string, ville?: string | null, pays?: string | null, accroche?: string | null } = {}): Promise<void> {
  await tx.execute(sql`INSERT INTO users (id, name, email) VALUES (${`u-${id}`}, ${`Compte ${id}`}, ${`${id}@exemple.test`})`)
  await tx.execute(sql`INSERT INTO vitrines (id, user_id, username, prenom, nom, metier, ville, pays, accroche)
    VALUES (${id}, ${`u-${id}`}, ${`v-${id}`}, ${options.prenom ?? 'Awa'}, ${options.nom ?? 'Test'}, ${options.metier ?? 'Cardiologue'},
      ${options.ville ?? null}, ${options.pays ?? null}, ${options.accroche ?? null})`)
}

async function lireVitrine(tx: Tx, id: string) {
  const r = await tx.execute<{
    explorer_metier_id: string | null, explorer_ville_id: string | null, explorer_texte: string, explorer_ouvert_le: Date | null, explorer_exclu_le: Date | null,
  }>(sql`SELECT explorer_metier_id, explorer_ville_id, explorer_texte, explorer_ouvert_le, explorer_exclu_le FROM vitrines WHERE id = ${id}`)
  return r.rows[0]!
}

async function litteraux(tx: Pick<typeof db, 'execute'>, table: string, nom: string): Promise<string[]> {
  const r = await tx.execute<{ definition: string }>(sql`
    SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid = ${`public.${table}`}::regclass AND conname = ${nom}`)
  return [...(r.rows[0]?.definition ?? '').matchAll(/'([^']*)'::text/g)].map((m) => m[1]!).filter((valeur) => valeur !== '')
}

describe('Explorer v1 : f_unaccent et la normalisation des termes', () => {
  it('should be IMMUTABLE, STRICT, and strip accents and ligatures (Yaoundé -> Yaounde)', async () => {
    const r = await db.execute<{ a: string, b: string, c: string | null, volatilite: string, stricte: boolean }>(sql`
      SELECT f_unaccent('Yaoundé') AS a, f_unaccent('Œuvre à Thiès') AS b, f_unaccent(NULL) AS c,
        (SELECT provolatile::text FROM pg_proc WHERE proname = 'f_unaccent') AS volatilite,
        (SELECT proisstrict FROM pg_proc WHERE proname = 'f_unaccent') AS stricte`)

    // unaccent développe « Œ » en « OE » : la casse est retirée ensuite par lower() (voir le corpus ci-dessous).
    expect(r.rows[0]).toEqual({ a: 'Yaounde', b: 'OEuvre a Thies', c: null, volatilite: 'i', stricte: true })
  })

  it('should compute terme_normalise exactly like normaliserTerme (shared/explorer.ts) on a corpus', async () => {
    const corpus = ['  Yaoundé ', 'DOUALA', 'Saint   Louis', 'Œuvre', 'Cæsar', 'Thiès', 'Chef d\'œuvre', 'Électricité solaire', 'Zoë\tCafé', 'ÇA va', 'Ñandú', 'Abomey-Calavi']
    await dansTransactionAnnulee(async (tx) => {
      await tx.execute(insererCategorie('t-cat', null, 1, null, 't-cat'))
      let rang = 0
      for (const terme of corpus) {
        rang += 1
        await tx.execute(sql`INSERT INTO explorer_synonymes (id, categorie_id, terme) VALUES (${`t-syn-${rang}`}, 't-cat', ${terme})`)
      }
      const lues = await tx.execute<{ id: string, terme: string, terme_normalise: string }>(sql`SELECT id, terme, terme_normalise FROM explorer_synonymes WHERE categorie_id = 't-cat' ORDER BY id`)
      const parId = new Map(lues.rows.map((l) => [l.terme, l.terme_normalise]))

      for (const terme of corpus) expect(parId.get(terme), JSON.stringify(terme)).toBe(normaliserTerme(terme))
    })
  })
})

describe('Explorer v1 : taxonomie (explorer_categories)', () => {
  it('should refuse a métier (niveau 3) WITHOUT parent, and a domain WITH a parent (explorer_categories_parent_check)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      const metierSansParent = await refus(tx, insererCategorie('t-m', null, 3, null, 't-m'))
      const domaineAvecParent = await refus(tx, insererCategorie('t-d', 'cat-sante', 1, 1, 't-d'))

      expect(metierSansParent).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'explorer_categories_parent_check' })
      expect(domaineAvecParent).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'explorer_categories_parent_check' })
    })
  })

  it('should refuse a parent_id WITHOUT parent_niveau (the composite foreign key alone would let it through: MATCH SIMPLE)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      const orphelin = await refus(tx, insererCategorie('t-o', 'cat-medecine', 3, null, 't-o'))
      const niveauSansParent = await refus(tx, insererCategorie('t-p', null, 1, 1, 't-p'))

      expect(orphelin).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'explorer_categories_parent_niveau_check' })
      expect(niveauSansParent).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'explorer_categories_parent_niveau_check' })
    })
  })

  it('should refuse an inconsistent level: parent_niveau <> niveau - 1, niveau out of 1..3', async () => {
    await dansTransactionAnnulee(async (tx) => {
      const sauteUnNiveau = await refus(tx, insererCategorie('t-s', 'cat-sante', 3, 1, 't-s'))
      const memeNiveau = await refus(tx, insererCategorie('t-n', 'cat-sante', 2, 2, 't-n'))
      const niveauQuatre = await refus(tx, insererCategorie('t-4', 'cat-cardiologue', 4, 3, 't-4'))
      const niveauZero = await refus(tx, insererCategorie('t-0', null, 0, null, 't-0'))

      expect(sauteUnNiveau).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'explorer_categories_parent_niveau_check' })
      expect(memeNiveau).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'explorer_categories_parent_niveau_check' })
      expect(niveauQuatre).toMatchObject({ sqlstate: CHECK_VIOLATION })
      expect(niveauQuatre.contrainte).toMatch(/^explorer_categories_(niveau|parent|parent_niveau)_check$/)
      expect(niveauZero).toMatchObject({ sqlstate: CHECK_VIOLATION })
      expect(niveauZero.contrainte).toMatch(/^explorer_categories_(niveau|parent|parent_niveau)_check$/)
    })
  })

  it('should refuse a parent whose REAL level differs from the declared parent_niveau (composite foreign key)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      // `cat-sante` est un domaine (niveau 1) : un métier ne peut pas se déclarer « enfant d'un niveau 2 » en le visant.
      const parentDeMauvaisNiveau = await refus(tx, insererCategorie('t-m', 'cat-sante', 3, 2, 't-m'))
      const parentInconnu = await refus(tx, insererCategorie('t-x', 'cat-n-existe-pas', 2, 1, 't-x'))

      expect(parentDeMauvaisNiveau).toMatchObject({ sqlstate: FOREIGN_KEY_VIOLATION, contrainte: 'explorer_categories_parent_fk' })
      expect(parentInconnu).toMatchObject({ sqlstate: FOREIGN_KEY_VIOLATION, contrainte: 'explorer_categories_parent_fk' })
    })
  })

  it('should accept the three-level chain, and refuse to delete a parent that still has children (RESTRICT)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await tx.execute(insererCategorie('t-d', null, 1, null, 't-domaine', { ordre: 5 }))
      await tx.execute(insererCategorie('t-c', 't-d', 2, 1, 't-categorie'))
      await tx.execute(insererCategorie('t-m', 't-c', 3, 2, 't-metier'))

      const suppression = await refus(tx, sql`DELETE FROM explorer_categories WHERE id = 't-d'`)
      await tx.execute(sql`DELETE FROM explorer_categories WHERE id IN ('t-m', 't-c', 't-d')`)

      expect(suppression).toMatchObject({ sqlstate: RESTRICT_VIOLATION, contrainte: 'explorer_categories_parent_fk' })
    })
  })

  it('should keep the slug UNIQUE across ALL levels, and refuse a malformed slug, label, order or description', async () => {
    await dansTransactionAnnulee(async (tx) => {
      const doublon = await refus(tx, insererCategorie('t-1', null, 1, null, 'cardiologue'))
      const majuscule = await refus(tx, insererCategorie('t-2', null, 1, null, 'Mauvais-Slug'))
      const espace = await refus(tx, insererCategorie('t-3', null, 1, null, 'deux mots'))
      const tiretFinal = await refus(tx, insererCategorie('t-4', null, 1, null, 'slug-'))
      const trop80 = await refus(tx, insererCategorie('t-5', null, 1, null, 'a'.repeat(81)))
      const libelleCourt = await refus(tx, insererCategorie('t-6', null, 1, null, 't-6', { libelle: ' a ' }))
      const ordreNegatif = await refus(tx, insererCategorie('t-7', null, 1, null, 't-7', { ordre: -1 }))
      const descriptionLongue = await refus(tx, insererCategorie('t-8', null, 1, null, 't-8', { description: 'x'.repeat(601) }))
      await tx.execute(insererCategorie('t-9', null, 1, null, 'a'.repeat(80), { libelle: 'Libellé valable', description: 'x'.repeat(600) }))

      expect(doublon).toMatchObject({ sqlstate: UNIQUE_VIOLATION, contrainte: 'explorer_categories_slug_unique' })
      for (const [nom, r] of Object.entries({ majuscule, espace, tiretFinal, trop80 })) expect(r, nom).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'explorer_categories_slug_check' })
      expect(libelleCourt).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'explorer_categories_libelle_check' })
      expect(ordreNegatif).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'explorer_categories_ordre_check' })
      expect(descriptionLongue).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'explorer_categories_description_check' })
    })
  })

  it('should seed the 13 domains, in the requested order, and give every domain at least one métier', async () => {
    const domaines = await db.execute<{ libelle: string }>(sql`SELECT libelle FROM explorer_categories WHERE niveau = 1 ORDER BY ordre`)
    const sansMetier = await db.execute<{ libelle: string }>(sql`
      SELECT d.libelle FROM explorer_categories d
      WHERE d.niveau = 1 AND NOT EXISTS (
        SELECT 1 FROM explorer_categories c JOIN explorer_categories m ON m.parent_id = c.id AND m.niveau = 3 WHERE c.parent_id = d.id)`)
    const niveaux = await db.execute<{ niveau: number, n: number }>(sql`SELECT niveau, count(*)::int AS n FROM explorer_categories GROUP BY niveau ORDER BY niveau`)

    expect(domaines.rows.map((d) => d.libelle)).toEqual(DOMAINES)
    expect(sansMetier.rows).toEqual([])
    expect(niveaux.rows).toEqual([{ niveau: 1, n: 13 }, { niveau: 2, n: 25 }, { niveau: 3, n: 36 }])
  })

  it('should seed EVERY METIERS_SUGGERES as a level-3 métier under a level-2 category of a domain, with at least one synonym', async () => {
    const metiers = await db.execute<{ libelle: string, categorie: string, domaine: string, synonymes: number }>(sql`
      SELECT m.libelle, c.libelle AS categorie, d.libelle AS domaine,
        (SELECT count(*)::int FROM explorer_synonymes s WHERE s.categorie_id = m.id) AS synonymes
      FROM explorer_categories m
      JOIN explorer_categories c ON c.id = m.parent_id AND c.niveau = 2
      JOIN explorer_categories d ON d.id = c.parent_id AND d.niveau = 1
      WHERE m.niveau = 3`)
    const parLibelle = new Map(metiers.rows.map((m) => [m.libelle, m]))

    for (const suggere of METIERS_SUGGERES) {
      expect(parLibelle.get(suggere), suggere).toBeDefined()
      expect(DOMAINES, suggere).toContain(parLibelle.get(suggere)!.domaine)
    }
    for (const m of metiers.rows) expect(m.synonymes, m.libelle).toBeGreaterThanOrEqual(1)
    // Quelques rattachements qui comptent pour le produit.
    expect(parLibelle.get('Cardiologue')).toMatchObject({ domaine: 'Santé', categorie: 'Médecine' })
    expect(parLibelle.get('Développeur web')).toMatchObject({ domaine: 'Technologie et numérique' })
    expect(parLibelle.get('Wedding planner')).toMatchObject({ domaine: 'Photo, vidéo et événementiel' })
    expect(parLibelle.get('Avocat')).toMatchObject({ domaine: 'Droit et justice' })
  })
})

describe('Explorer v1 : synonymes (explorer_synonymes)', () => {
  it('should keep a term UNIQUE once normalised (case, accents, spaces), across ALL categories', async () => {
    await dansTransactionAnnulee(async (tx) => {
      // `docteur` existe déjà (médecin généraliste) ; « DÔCTEUR  » en est la même forme normalisée.
      const existant = await refus(tx, sql`INSERT INTO explorer_synonymes (id, categorie_id, terme) VALUES ('t-s1', 'cat-cardiologue', 'DÔCTEUR  ')`)
      await tx.execute(sql`INSERT INTO explorer_synonymes (id, categorie_id, terme) VALUES ('t-s2', 'cat-cardiologue', 'docteur du cœur')`)
      const autreCategorie = await refus(tx, sql`INSERT INTO explorer_synonymes (id, categorie_id, terme) VALUES ('t-s3', 'cat-pediatre', 'Docteur du Coeur')`)

      expect(existant).toMatchObject({ sqlstate: UNIQUE_VIOLATION, contrainte: 'explorer_synonymes_terme_normalise_unique' })
      expect(autreCategorie).toMatchObject({ sqlstate: UNIQUE_VIOLATION, contrainte: 'explorer_synonymes_terme_normalise_unique' })
    })
  })

  it('should refuse to WRITE terme_normalise (generated), a one-letter term and an unknown category', async () => {
    await dansTransactionAnnulee(async (tx) => {
      const ecriture = await refus(tx, sql`INSERT INTO explorer_synonymes (id, categorie_id, terme, terme_normalise) VALUES ('t-g', 'cat-cardiologue', 'abc', 'abc')`)
      const court = await refus(tx, sql`INSERT INTO explorer_synonymes (id, categorie_id, terme) VALUES ('t-c', 'cat-cardiologue', ' a ')`)
      const sansCategorie = await refus(tx, sql`INSERT INTO explorer_synonymes (id, categorie_id, terme) VALUES ('t-k', 'cat-n-existe-pas', 'terme valide')`)

      expect(ecriture.sqlstate).toBe(GENERATED_ALWAYS)
      expect(court).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'explorer_synonymes_terme_check' })
      expect(sansCategorie).toMatchObject({ sqlstate: FOREIGN_KEY_VIOLATION })
    })
  })

  it('should delete the synonyms with their category (CASCADE) and resolve a typo through the trigram index', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await tx.execute(insererCategorie('t-c', null, 1, null, 't-cascade'))
      await tx.execute(sql`INSERT INTO explorer_synonymes (id, categorie_id, terme) VALUES ('t-s', 't-c', 'terme rattaché')`)
      await tx.execute(sql`DELETE FROM explorer_categories WHERE id = 't-c'`)
      const restants = await tx.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM explorer_synonymes WHERE id = 't-s'`)
      const faute = await tx.execute<{ categorie_id: string, terme_normalise: string }>(sql`
        SELECT categorie_id, terme_normalise FROM explorer_synonymes WHERE terme_normalise % 'docter' ORDER BY similarity(terme_normalise, 'docter') DESC LIMIT 1`)
      await tx.execute(sql`SET LOCAL enable_seqscan = off`)
      const plan = await tx.execute(sql`EXPLAIN (FORMAT JSON) SELECT categorie_id FROM explorer_synonymes WHERE terme_normalise % 'docter'`)

      expect(restants.rows[0]!.n).toBe(0)
      expect(faute.rows[0]).toEqual({ categorie_id: 'cat-medecin-generaliste', terme_normalise: 'docteur' })
      expect(JSON.stringify(plan.rows)).toContain('explorer_synonymes_terme_trgm_idx')
    })
  })
})

describe('Explorer v1 : villes et variantes', () => {
  it('should open EXACTLY the seven countries of the migrations (0039, and 0041 for France), and no other', async () => {
    const ouverts = await db.execute<{ code: string }>(sql`SELECT code FROM pays WHERE explorer_ouvert ORDER BY code`)
    const colonne = await db.execute<{ is_nullable: string, column_default: string }>(sql`
      SELECT is_nullable, column_default FROM information_schema.columns WHERE table_name = 'pays' AND column_name = 'explorer_ouvert'`)
    const autres = await db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM pays WHERE NOT explorer_ouvert`)

    expect(ouverts.rows.map((p) => p.code)).toEqual(PAYS_OUVERTS)
    expect(colonne.rows[0]).toEqual({ is_nullable: 'NO', column_default: 'false' })
    expect(autres.rows[0]!.n).toBeGreaterThan(0)
  })

  it('should seed the 54 cities of the seven countries, each reachable by its own name and each in an OPEN country', async () => {
    const parPays = await db.execute<{ pays_code: string, n: number }>(sql`SELECT pays_code, count(*)::int AS n FROM explorer_villes GROUP BY pays_code ORDER BY pays_code`)
    const horsPays = await db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM explorer_villes v JOIN pays p ON p.code = v.pays_code WHERE NOT p.explorer_ouvert`)
    const sansVariante = await db.execute<{ id: string }>(sql`
      SELECT v.id FROM explorer_villes v
      WHERE NOT EXISTS (SELECT 1 FROM explorer_villes_variantes x WHERE x.ville_id = v.id AND x.terme_normalise = btrim(regexp_replace(lower(f_unaccent(v.libelle)), '\\s+', ' ', 'g')))`)
    const yaounde = await db.execute<{ pays_code: string, slug: string, libelle: string }>(sql`
      SELECT v.pays_code, v.slug, v.libelle FROM explorer_villes_variantes x JOIN explorer_villes v ON v.id = x.ville_id WHERE x.pays_code = 'CM' AND x.terme_normalise = 'yaounde'`)

    expect(parPays.rows).toEqual([
      { pays_code: 'BJ', n: 4 }, { pays_code: 'CG', n: 3 }, { pays_code: 'CI', n: 7 }, { pays_code: 'CM', n: 15 }, { pays_code: 'FR', n: 14 }, { pays_code: 'GA', n: 4 }, { pays_code: 'SN', n: 7 },
    ])
    expect(horsPays.rows[0]!.n).toBe(0)
    // 54 libellés + 12 écritures supplémentaires (avec ou sans tiret, anciens noms) : aucune ligne perdue par ON CONFLICT.
    expect((await db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM explorer_villes_variantes`)).rows[0]!.n).toBe(66)
    expect(sansVariante.rows).toEqual([])
    expect(yaounde.rows).toEqual([{ pays_code: 'CM', slug: 'yaounde', libelle: 'Yaoundé' }])
  })

  it('should keep slug unique PER COUNTRY, refuse an unknown country, and let the same name live in two countries', async () => {
    await dansTransactionAnnulee(async (tx) => {
      const doublon = await refus(tx, sql`INSERT INTO explorer_villes (id, pays_code, slug, libelle) VALUES ('t-v1', 'CM', 'douala', 'Douala bis')`)
      const paysInconnu = await refus(tx, sql`INSERT INTO explorer_villes (id, pays_code, slug, libelle) VALUES ('t-v2', 'ZZ', 'ville', 'Ville')`)
      const slugInvalide = await refus(tx, sql`INSERT INTO explorer_villes (id, pays_code, slug, libelle) VALUES ('t-v3', 'BF', 'Ouaga Dougou', 'Ouagadougou')`)
      await tx.execute(sql`INSERT INTO explorer_villes (id, pays_code, slug, libelle) VALUES ('t-v4', 'BF', 'man', 'Man')`)

      expect(doublon).toMatchObject({ sqlstate: UNIQUE_VIOLATION, contrainte: 'explorer_villes_pays_slug_unique' })
      expect(paysInconnu).toMatchObject({ sqlstate: FOREIGN_KEY_VIOLATION, contrainte: 'explorer_villes_pays_code_pays_code_fk' })
      expect(slugInvalide).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'explorer_villes_slug_check' })
    })
  })

  it('should refuse a variant attached to a city of ANOTHER country, and a variant duplicated within a country (accents and case ignored)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      const autrePays = await refus(tx, sql`INSERT INTO explorer_villes_variantes (id, ville_id, pays_code, terme) VALUES ('t-x1', 'ville-cm-douala', 'CI', 'Doualaa')`)
      const doublon = await refus(tx, sql`INSERT INTO explorer_villes_variantes (id, ville_id, pays_code, terme) VALUES ('t-x2', 'ville-cm-bafoussam', 'CM', 'YAOUNDÉ')`)
      const ecriture = await refus(tx, sql`INSERT INTO explorer_villes_variantes (id, ville_id, pays_code, terme, terme_normalise) VALUES ('t-x3', 'ville-cm-douala', 'CM', 'Duala 2', 'duala 2')`)
      await tx.execute(sql`INSERT INTO explorer_villes (id, pays_code, slug, libelle) VALUES ('t-v', 'BF', 'man', 'Man')`)
      await tx.execute(sql`INSERT INTO explorer_villes_variantes (id, ville_id, pays_code, terme) VALUES ('t-x4', 't-v', 'BF', 'Man')`)

      expect(autrePays).toMatchObject({ sqlstate: FOREIGN_KEY_VIOLATION, contrainte: 'explorer_villes_variantes_ville_fk' })
      expect(doublon).toMatchObject({ sqlstate: UNIQUE_VIOLATION, contrainte: 'explorer_villes_variantes_pays_terme_unique' })
      expect(ecriture.sqlstate).toBe(GENERATED_ALWAYS)
    })
  })

  it('should delete the variants with their city (CASCADE) and detach the vitrines (ON DELETE SET NULL), never deleting them', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await creerVitrine(tx, 'a', { ville: 'Douala', pays: 'CM' })
      await tx.execute(sql`UPDATE vitrines SET explorer_ville_id = 'ville-cm-douala' WHERE id = 'a'`)
      await tx.execute(sql`DELETE FROM explorer_villes WHERE id = 'ville-cm-douala'`)

      const vitrine = await lireVitrine(tx, 'a')
      const variantes = await tx.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM explorer_villes_variantes WHERE ville_id = 'ville-cm-douala'`)

      expect(vitrine.explorer_ville_id).toBeNull()
      expect(variantes.rows[0]!.n).toBe(0)
    })
  })
})

describe('Explorer v1 : vitrines (état, rattachement, texte de recherche)', () => {
  it('should leave every Explorer column empty on a new vitrine (nothing opens by itself)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await creerVitrine(tx, 'a')
      const r = await tx.execute<Record<string, unknown>>(sql`
        SELECT explorer_ouvert_le, explorer_choisi_le, explorer_prevenu_le, explorer_exclu_le, explorer_exclusion_motif, explorer_metier_id, explorer_ville_id
        FROM vitrines WHERE id = 'a'`)

      expect(r.rows[0]).toEqual({
        explorer_ouvert_le: null, explorer_choisi_le: null, explorer_prevenu_le: null, explorer_exclu_le: null,
        explorer_exclusion_motif: null, explorer_metier_id: null, explorer_ville_id: null,
      })
    })
  })

  it('should require the exclusion date and its motive (5-500 characters, not blank) TOGETHER or NOT AT ALL', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await creerVitrine(tx, 'a')
      const sansMotif = await refus(tx, sql`UPDATE vitrines SET explorer_exclu_le = now() WHERE id = 'a'`)
      const sansDate = await refus(tx, sql`UPDATE vitrines SET explorer_exclusion_motif = 'Motif valable' WHERE id = 'a'`)
      const trop4 = await refus(tx, sql`UPDATE vitrines SET explorer_exclu_le = now(), explorer_exclusion_motif = 'abcd' WHERE id = 'a'`)
      const blanc = await refus(tx, sql`UPDATE vitrines SET explorer_exclu_le = now(), explorer_exclusion_motif = '          ' WHERE id = 'a'`)
      const trop500 = await refus(tx, sql`UPDATE vitrines SET explorer_exclu_le = now(), explorer_exclusion_motif = ${'x'.repeat(501)} WHERE id = 'a'`)
      await tx.execute(sql`UPDATE vitrines SET explorer_exclu_le = now(), explorer_exclusion_motif = ${'x'.repeat(500)} WHERE id = 'a'`)
      const leve = await refus(tx, sql`UPDATE vitrines SET explorer_exclu_le = NULL WHERE id = 'a'`)
      await tx.execute(sql`UPDATE vitrines SET explorer_exclu_le = NULL, explorer_exclusion_motif = NULL WHERE id = 'a'`)

      for (const [nom, r] of Object.entries({ sansMotif, sansDate, trop4, blanc, trop500, leve })) {
        expect(r, nom).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'vitrines_explorer_exclusion_check' })
      }
    })
  })

  it('should accept only a METIER (niveau 3) as explorer_metier_id, and protect a used métier from deletion (RESTRICT)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await creerVitrine(tx, 'a')
      const domaine = await refus(tx, sql`UPDATE vitrines SET explorer_metier_id = 'cat-sante' WHERE id = 'a'`)
      const categorie = await refus(tx, sql`UPDATE vitrines SET explorer_metier_id = 'cat-medecine' WHERE id = 'a'`)
      const inconnu = await refus(tx, sql`UPDATE vitrines SET explorer_metier_id = 'cat-n-existe-pas' WHERE id = 'a'`)
      await tx.execute(sql`UPDATE vitrines SET explorer_metier_id = 'cat-cardiologue' WHERE id = 'a'`)
      // Le déclencheur couvre aussi l'INSERT.
      await tx.execute(sql`INSERT INTO users (id, name, email) VALUES ('u-b', 'Compte b', 'b@exemple.test')`)
      const insertion = await refus(tx, sql`INSERT INTO vitrines (id, user_id, username, prenom, nom, metier, explorer_metier_id)
        VALUES ('b', 'u-b', 'v-b', 'B', 'B', 'Métier', 'cat-medecine')`)
      const suppression = await refus(tx, sql`DELETE FROM explorer_categories WHERE id = 'cat-cardiologue'`)

      for (const [nom, r] of Object.entries({ domaine, categorie, inconnu })) {
        expect(r, nom).toMatchObject({ sqlstate: CHECK_VIOLATION })
        expect(r.message, nom).toContain('doit viser un metier (niveau 3)')
      }
      expect(insertion).toMatchObject({ sqlstate: CHECK_VIOLATION })
      expect(suppression).toMatchObject({ sqlstate: RESTRICT_VIOLATION, contrainte: 'vitrines_explorer_metier_id_explorer_categories_id_fk' })
      expect((await lireVitrine(tx, 'a')).explorer_metier_id).toBe('cat-cardiologue')
    })
  })

  it('should generate explorer_texte (lower case, no accents) from prenom, nom, metier, accroche and ville, and follow every change', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await creerVitrine(tx, 'a', { prenom: 'Cabrel', nom: 'Nguesso', metier: 'Cardiologue interventionnel', ville: 'Yaoundé', accroche: 'Rendez-vous à Édéa' })
      const avant = (await lireVitrine(tx, 'a')).explorer_texte
      await tx.execute(sql`UPDATE vitrines SET accroche = NULL, ville = 'Thiès' WHERE id = 'a'`)
      const apres = (await lireVitrine(tx, 'a')).explorer_texte
      const ecriture = await refus(tx, sql`UPDATE vitrines SET explorer_texte = 'autre' WHERE id = 'a'`)

      expect(avant).toBe('cabrel nguesso cardiologue interventionnel rendez-vous a edea yaounde')
      expect(apres).toBe('cabrel nguesso cardiologue interventionnel  thies')
      expect(ecriture.sqlstate).toBe(GENERATED_ALWAYS)
    })
  })

  it('should serve the real queries from the indexes: category page, city page (partial) and text search (trigram)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      // Un jeu de lignes réaliste (3 métiers, 5 villes, la moitié ouvertes) et des statistiques à jour : sans cela le planificateur n'a
      // aucune raison de préférer l'un des deux index partiels.
      await tx.execute(sql`INSERT INTO users (id, name, email) SELECT 'g-' || i, 'Compte', 'g' || i || '@exemple.test' FROM generate_series(1, 400) AS i`)
      await tx.execute(sql`INSERT INTO vitrines (id, user_id, username, prenom, nom, metier, explorer_metier_id, explorer_ville_id, explorer_ouvert_le)
        SELECT 'g-' || i, 'g-' || i, 'g-' || i, 'P', 'N', 'Métier', (ARRAY['cat-cardiologue','cat-dentiste','cat-avocat'])[1 + i % 3],
          (ARRAY['ville-cm-douala','ville-cm-yaounde','ville-ci-abidjan','ville-sn-dakar','ville-ga-libreville'])[1 + i % 5],
          CASE WHEN i % 2 = 0 THEN now() END
        FROM generate_series(1, 400) AS i`)
      await tx.execute(sql`ANALYZE vitrines`)
      await tx.execute(sql`SET LOCAL enable_seqscan = off`)
      const categorie = await tx.execute(sql`EXPLAIN (FORMAT JSON) SELECT id FROM vitrines
        WHERE explorer_metier_id = 'cat-cardiologue' AND explorer_ouvert_le IS NOT NULL AND explorer_exclu_le IS NULL`)
      const ville = await tx.execute(sql`EXPLAIN (FORMAT JSON) SELECT id FROM vitrines
        WHERE explorer_ville_id = 'ville-cm-douala' AND explorer_ouvert_le IS NOT NULL AND explorer_exclu_le IS NULL`)
      const recherche = await tx.execute(sql`EXPLAIN (FORMAT JSON) SELECT id FROM vitrines WHERE explorer_texte LIKE '%yaounde%'`)
      const index = await tx.execute<{ indexname: string, indexdef: string }>(sql`SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'vitrines' AND indexname LIKE 'vitrines_explorer_%' ORDER BY 1`)

      expect(JSON.stringify(categorie.rows)).toContain('vitrines_explorer_metier_idx')
      expect(JSON.stringify(ville.rows)).toContain('vitrines_explorer_ville_idx')
      expect(JSON.stringify(recherche.rows)).toContain('vitrines_explorer_texte_trgm_idx')
      expect(index.rows.map((i) => i.indexname)).toEqual(['vitrines_explorer_metier_idx', 'vitrines_explorer_texte_trgm_idx', 'vitrines_explorer_ville_idx'])
      expect(index.rows[1]!.indexdef).toContain('gin_trgm_ops')
      expect(index.rows[0]!.indexdef).toContain('WHERE ((explorer_ouvert_le IS NOT NULL) AND (explorer_exclu_le IS NULL))')
    })
  })

  it('should keep two tenants apart: excluding one vitrine changes nothing for the other, and the listing query only returns the open, non-excluded one', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await creerVitrine(tx, 'a', { metier: 'Cardiologue', ville: 'Douala', pays: 'CM' })
      await creerVitrine(tx, 'b', { metier: 'Cardiologue', ville: 'Douala', pays: 'CM' })
      await tx.execute(sql`UPDATE vitrines SET explorer_metier_id = 'cat-cardiologue', explorer_ville_id = 'ville-cm-douala', explorer_ouvert_le = now(), explorer_choisi_le = now()`)
      const avant = await tx.execute<{ id: string }>(sql`SELECT id FROM vitrines WHERE explorer_metier_id = 'cat-cardiologue' AND explorer_ouvert_le IS NOT NULL AND explorer_exclu_le IS NULL ORDER BY id`)
      await tx.execute(sql`UPDATE vitrines SET explorer_exclu_le = now(), explorer_exclusion_motif = 'Contenu non conforme' WHERE id = 'a'`)
      const apres = await tx.execute<{ id: string }>(sql`SELECT id FROM vitrines WHERE explorer_metier_id = 'cat-cardiologue' AND explorer_ouvert_le IS NOT NULL AND explorer_exclu_le IS NULL ORDER BY id`)
      const b = await lireVitrine(tx, 'b')

      expect(avant.rows.map((r) => r.id)).toEqual(['a', 'b'])
      expect(apres.rows.map((r) => r.id)).toEqual(['b'])
      expect(b).toMatchObject({ explorer_metier_id: 'cat-cardiologue', explorer_ville_id: 'ville-cm-douala', explorer_exclu_le: null })
      expect(b.explorer_ouvert_le).not.toBeNull()
    })
  })
})

describe('Explorer v1 : rétro-remplissage des vitrines existantes (SQL de la migration)', () => {
  /** Les deux UPDATE de rétro-remplissage, tels qu'écrits dans la migration. */
  function retroRemplissage(): string[] {
    const instructions = instructionsUp().filter((i) => /UPDATE "vitrines" v SET "explorer_(metier|ville)_id"/.test(i))
    expect(instructions).toHaveLength(2)
    return instructions
  }

  it('should attach métier and city by normalised term, within the vitrine country, and leave the rest untouched', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await creerVitrine(tx, 'v1', { metier: 'Cardiologue', ville: 'Douala', pays: 'CM' })
      await creerVitrine(tx, 'v2', { metier: 'médecin  GÉNÉRALISTE', ville: ' yaoundé ', pays: 'CM' })
      await creerVitrine(tx, 'v3', { metier: 'Docteur', ville: 'Port Gentil', pays: 'GA' })
      await creerVitrine(tx, 'v4', { metier: 'Plombière', ville: 'Saint Louis', pays: 'SN' })
      await creerVitrine(tx, 'v5', { metier: 'Cardiologue interventionnel', ville: 'Douala', pays: 'FR' })
      await creerVitrine(tx, 'v6', { metier: 'Santé', ville: 'Douala', pays: null })
      await creerVitrine(tx, 'v7', { metier: 'Cardiologue', ville: null, pays: 'CM' })
      await creerVitrine(tx, 'v8', { metier: 'Pédiatre', ville: 'Douala', pays: 'CM' })
      await tx.execute(sql`UPDATE vitrines SET explorer_metier_id = 'cat-dentiste' WHERE id = 'v8'`)
      for (const instruction of retroRemplissage()) await tx.execute(sql.raw(instruction))

      const lues = Object.fromEntries(await Promise.all(['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8'].map(async (id) => {
        const v = await lireVitrine(tx, id)
        return [id, [v.explorer_metier_id, v.explorer_ville_id]] as const
      })))

      expect(lues.v1).toEqual(['cat-cardiologue', 'ville-cm-douala'])
      expect(lues.v2).toEqual(['cat-medecin-generaliste', 'ville-cm-yaounde'])
      // Synonyme « docteur » -> médecin généraliste ; variante « Port Gentil » (sans tiret) du Gabon.
      expect(lues.v3).toEqual(['cat-medecin-generaliste', 'ville-ga-port-gentil'])
      expect(lues.v4).toEqual(['cat-plombier', 'ville-sn-saint-louis'])
      // Métier inconnu : jamais deviné ; pays hors Explorer : aucune ville ; domaine (niveau 1) : pas un métier ; sans pays ou sans ville : rien.
      expect(lues.v5).toEqual([null, null])
      expect(lues.v6).toEqual([null, null])
      expect(lues.v7).toEqual(['cat-cardiologue', null])
      // Un rattachement déjà posé n'est jamais écrasé.
      expect(lues.v8).toEqual(['cat-dentiste', 'ville-cm-douala'])
    })
  })

  it('should scope the city to the COUNTRY (same name in two countries), and be idempotent when replayed', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await tx.execute(sql`INSERT INTO explorer_villes (id, pays_code, slug, libelle) VALUES ('t-man-bf', 'BF', 'man', 'Man')`)
      await tx.execute(sql`INSERT INTO explorer_villes_variantes (id, ville_id, pays_code, terme) VALUES ('t-man-bf-v', 't-man-bf', 'BF', 'Man')`)
      await creerVitrine(tx, 'ci', { ville: 'Man', pays: 'CI' })
      await creerVitrine(tx, 'bf', { ville: 'Man', pays: 'BF' })
      await creerVitrine(tx, 'cm', { ville: 'Man', pays: 'CM' })
      for (const instruction of retroRemplissage()) await tx.execute(sql.raw(instruction))
      const premiere = await tx.execute<{ id: string, explorer_ville_id: string | null }>(sql`SELECT id, explorer_ville_id FROM vitrines ORDER BY id`)
      for (const instruction of retroRemplissage()) await tx.execute(sql.raw(instruction))
      const seconde = await tx.execute<{ id: string, explorer_ville_id: string | null }>(sql`SELECT id, explorer_ville_id FROM vitrines ORDER BY id`)

      expect(premiere.rows).toEqual([
        { id: 'bf', explorer_ville_id: 't-man-bf' },
        { id: 'ci', explorer_ville_id: 'ville-ci-man' },
        { id: 'cm', explorer_ville_id: null },
      ])
      expect(seconde.rows).toEqual(premiere.rows)
    })
  })
})

describe('Explorer v1 : e-mails d\'Explorer dans l\'outbox', () => {
  function inserer(id: string, type: string, occurrence: string, categorie = 'transactionnel', entite = 'utilisateur'): SQL {
    return sql`INSERT INTO emails_transactionnels (id, type, entite_type, entite_id, occurrence, categorie) VALUES (${id}, ${type}, ${entite}, ${`u-${id}`}, ${occurrence}, ${categorie})`
  }

  it('should hold in the type CHECK the 22 older types plus EXACTLY the three of shared/explorer.ts (25), and require an occurrence for them', async () => {
    const types = await litteraux(db, 'emails_transactionnels', 'emails_transactionnels_type_check')
    const occurrences = await litteraux(db, 'emails_transactionnels', 'emails_transactionnels_occurrence_requise_check')

    expect(types.sort()).toEqual([...TYPES_0037, ...EXPLORER_TYPES_EMAIL].sort())
    expect(types).toHaveLength(25)
    for (const type of EXPLORER_TYPES_EMAIL) expect(occurrences, type).toContain(type)
    expect(occurrences).toHaveLength(12)
  })

  it('should accept the three types as transactional e-mails of the entity `utilisateur`, with the occurrence EXPLORER:V1 or an ISO date', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await tx.execute(inserer('e1', 'utilisateur_explorer_prevenance', 'EXPLORER:V1'))
      await tx.execute(inserer('e2', 'utilisateur_explorer_exclue', 'EXCL:2026-12-22T10:00:00.000Z'))
      await tx.execute(inserer('e3', 'utilisateur_explorer_retablie', 'RETAB:2026-12-23T10:00:00.000Z'))
      // Une exclusion rétablie puis reposée : une autre occurrence, donc un autre e-mail (l'unicité porte sur l'occurrence).
      await tx.execute(sql`INSERT INTO emails_transactionnels (id, type, entite_type, entite_id, occurrence) VALUES ('e4', 'utilisateur_explorer_exclue', 'utilisateur', 'u-e2', 'EXCL:2026-12-24T10:00:00.000Z')`)
      const memeOccurrence = await refus(tx, sql`INSERT INTO emails_transactionnels (id, type, entite_type, entite_id, occurrence) VALUES ('e5', 'utilisateur_explorer_exclue', 'utilisateur', 'u-e2', 'EXCL:2026-12-22T10:00:00.000Z')`)

      expect(memeOccurrence).toMatchObject({ sqlstate: UNIQUE_VIOLATION, contrainte: 'emails_transactionnels_entite_evenement_unique' })
      expect('EXCL:2026-12-22T10:00:00.000Z'.length).toBeLessThanOrEqual(32)
    })
  })

  it('should refuse an empty occurrence, a `relationnel` category, another entity, a lower-case occurrence and an unknown type', async () => {
    await dansTransactionAnnulee(async (tx) => {
      for (const type of EXPLORER_TYPES_EMAIL) {
        const sansOccurrence = await refus(tx, inserer(`s-${type}`, type, ''))
        const relationnel = await refus(tx, inserer(`r-${type}`, type, 'EXPLORER:V1', 'relationnel'))
        const autreEntite = await refus(tx, inserer(`e-${type}`, type, 'EXPLORER:V1', 'transactionnel', 'reservation'))
        const minuscule = await refus(tx, inserer(`m-${type}`, type, 'explorer:v1'))

        expect(sansOccurrence, type).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'emails_transactionnels_occurrence_requise_check' })
        expect(relationnel, type).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'emails_transactionnels_categorie_type_check' })
        expect(autreEntite, type).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'emails_transactionnels_entite_coherence_check' })
        expect(minuscule, type).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'emails_transactionnels_occurrence_check' })
      }
      const inconnu = await refus(tx, inserer('x', 'utilisateur_explorer_inconnue', 'EXPLORER:V1'))

      expect(inconnu).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'emails_transactionnels_type_check' })
    })
  })
})

describe('Explorer v1 : source de visite `explorer`', () => {
  it('should list 19 sources, the 18 older ones plus `explorer`, in both visits tables', async () => {
    const vues = await litteraux(db, 'vues', 'vues_source_check')
    const agregats = await litteraux(db, 'statistiques_jour_sources', 'sjs_source_check')

    expect(vues.sort()).toEqual([...SOURCES_0038, 'explorer'].sort())
    expect(agregats.sort()).toEqual([...SOURCES_0038, 'explorer'].sort())
  })

  it('should record a visit and its daily aggregate from `explorer`, and still refuse an unknown source', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await creerVitrine(tx, 'a')
      const empreinte = 'a'.repeat(64)
      await tx.execute(sql`INSERT INTO vues (id, vitrine_id, jour, empreinte, page_type, source, appareil) VALUES ('vue-1', 'a', '2026-12-22', ${empreinte}, 'accueil', 'explorer', 'mobile')`)
      await tx.execute(sql`INSERT INTO statistiques_jour_sources (vitrine_id, jour, source, visites) VALUES ('a', '2026-12-22', 'explorer', 1)`)
      const vueInconnue = await refus(tx, sql`INSERT INTO vues (id, vitrine_id, jour, empreinte, page_type, source, appareil) VALUES ('vue-2', 'a', '2026-12-22', ${empreinte}, 'accueil', 'annuaire', 'mobile')`)
      const agregatInconnu = await refus(tx, sql`INSERT INTO statistiques_jour_sources (vitrine_id, jour, source, visites) VALUES ('a', '2026-12-22', 'annuaire', 1)`)

      expect(vueInconnue).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'vues_source_check' })
      expect(agregatInconnu).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'sjs_source_check' })
    })
  })
})
