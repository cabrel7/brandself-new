// Explorer : reconnaît une ville ou un pays dans la saisie libre (« plombier Abidjan », « avocat au Sénégal »). Mots ENTIERS seulement, comparés sans
// accents, casse ni ponctuation aux écritures connues : jamais de ressemblance, donc jamais de lieu deviné. Le lieu trouvé est retiré du texte cherché.
import { sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import type { FiltresDetectesExplorerDTO } from '../../../shared/dto/explorer'
import { normaliserTerme } from '../../../shared/explorer'
import { estMotDeLiaison } from '../../../shared/explorer-termes'
import { db } from '../../utils/db'
import { compteurDe } from './compteurs'
import type { Compteurs } from './compteurs'

/** Le nom de lieu le plus long compte cinq mots (« République démocratique du Congo »). */
const MOTS_LIEU_MAX = 5

export interface LieuSaisi {
  filtres: FiltresDetectesExplorerDTO
  /** Code du pays reconnu, ou celui de la ville reconnue. */
  pays: string
  /** La saisie, telle qu'écrite, sans le lieu ni les mots de liaison qui l'introduisent ; peut être vide. */
  reste: string
}

type LigneLieu = { type: 'ville' | 'pays', id: string, slug: string, libelle: string, pays: string, ecriture: string }
interface Mot { texte: string, debut: number, fin: number }
interface Passage { ecriture: string, premier: number, dernier: number }

function sqlEcriture(texte: SQL): SQL {
  return sql`btrim(regexp_replace(lower(f_unaccent(${texte})), '[^a-z0-9]+', ' ', 'g'))`
}

const ALPHANUMERIQUE = /^[a-z0-9]+$/
const ACCENT_COMBINANT = /^\p{M}$/u

/** Mots normalisés de la saisie, avec leur place dans le texte d'ORIGINE (« œ » donne deux lettres, un accent décomposé aucune). */
function decouperMots(saisie: string): Mot[] {
  const mots: Mot[] = []
  let position = 0
  let ouvert = false
  for (const signe of saisie) {
    const lettres = normaliserTerme(signe)
    const fin = position + signe.length
    const dernier = mots.at(-1)
    if (ouvert && dernier !== undefined && (ALPHANUMERIQUE.test(lettres) || ACCENT_COMBINANT.test(signe))) {
      dernier.texte += lettres
      dernier.fin = fin
    } else {
      ouvert = ALPHANUMERIQUE.test(lettres)
      if (ouvert) mots.push({ texte: lettres, debut: position, fin })
    }
    position = fin
  }
  return mots
}

/** Suites de 1 à MOTS_LIEU_MAX mots : la plus longue d'abord, puis la plus à droite (le lieu suit d'ordinaire le métier). */
function passages(mots: Mot[]): Passage[] {
  const liste: Passage[] = []
  for (let taille = Math.min(MOTS_LIEU_MAX, mots.length); taille >= 1; taille--) {
    for (let premier = mots.length - taille; premier >= 0; premier--) {
      liste.push({ ecriture: mots.slice(premier, premier + taille).map((m) => m.texte).join(' '), premier, dernier: premier + taille - 1 })
    }
  }
  return liste
}

function sansLieu(saisie: string, mots: Mot[], retires: Passage[]): string {
  const exclus = new Set<number>()
  for (const { premier, dernier } of retires) {
    for (let i = premier; i <= dernier; i++) exclus.add(i)
    for (let i = premier - 1; i >= 0 && estMotDeLiaison(mots[i]?.texte ?? ''); i--) exclus.add(i)
  }
  let reste = saisie
  for (const i of [...exclus].sort((a, b) => b - a)) {
    const mot = mots[i]
    if (mot !== undefined) reste = `${reste.slice(0, mot.debut)} ${reste.slice(mot.fin)}`
  }
  // Ponctuation laissée seule par le retrait (« photographe, », « d' »).
  return reste.split(/\s+/).map((m) => m.replace(/^[,;:.!?()'’"-]+|[,;:.!?()'’"-]+$/g, '')).filter((m) => m !== '').join(' ')
}

/** `saisie` : le texte envoyé. Seuls les lieux OUVERTS comptent (un pays fermé n'est pas un filtre possible : il reste un mot cherché). Deux villes homonymes : celle du pays écrit à côté, sinon la plus fournie. */
export async function lireLieuSaisi(saisie: string, compteurs: Compteurs): Promise<LieuSaisi | null> {
  const mots = decouperMots(saisie)
  if (mots.length === 0) return null
  const possibles = passages(mots)
  const ecritures = sql.join([...new Set(possibles.map((p) => p.ecriture))].map((e) => sql`${e}`), sql`, `)
  const { rows } = await db.execute<LigneLieu>(sql`
    SELECT * FROM (
      SELECT 'ville' AS type, e.id, e.slug, e.libelle, e.pays_code AS pays, ${sqlEcriture(sql`x.terme`)} AS ecriture
        FROM explorer_villes_variantes x JOIN explorer_villes e ON e.id = x.ville_id AND e.actif JOIN pays p ON p.code = e.pays_code AND p.explorer_ouvert
      UNION
      SELECT 'ville', e.id, e.slug, e.libelle, e.pays_code, ${sqlEcriture(sql`e.libelle`)}
        FROM explorer_villes e JOIN pays p ON p.code = e.pays_code AND p.explorer_ouvert WHERE e.actif
      UNION
      SELECT 'pays', p.code, lower(p.code), p.libelle, p.code, ${sqlEcriture(sql`p.libelle`)} FROM pays p WHERE p.explorer_ouvert
    ) lieux WHERE ecriture IN (${ecritures}) ORDER BY id`)
  if (rows.length === 0) return null

  const passageDe = (type: LigneLieu['type']): Passage | undefined => possibles.find((p) => rows.some((l) => l.type === type && l.ecriture === p.ecriture))
  const passagePays = passageDe('pays')
  const passageVille = passageDe('ville')
  const pays = rows.find((l) => l.type === 'pays' && l.ecriture === passagePays?.ecriture)
  const villes = rows
    .filter((l) => l.type === 'ville' && l.ecriture === passageVille?.ecriture)
    .sort((a, b) => Number(b.pays === pays?.pays) - Number(a.pays === pays?.pays) || compteurDe(compteurs.villes, b.id).nombre - compteurDe(compteurs.villes, a.id).nombre)
  const reste = sansLieu(saisie, mots, [passagePays, passageVille].filter((p): p is Passage => p !== undefined))
  const ville = villes[0]
  if (ville !== undefined) return { filtres: { ville: { slug: ville.slug, libelle: ville.libelle, pays: ville.pays } }, pays: ville.pays, reste }
  if (pays !== undefined) return { filtres: { pays: { code: pays.pays, libelle: pays.libelle } }, pays: pays.pays, reste }
  return null
}
