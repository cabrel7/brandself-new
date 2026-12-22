import { eq } from 'drizzle-orm'
import { db } from '../../../server/utils/db'
import { generationsIa, progressionsInscription } from '../../../shared/db/schema'
import { schemaPropositionRepli } from '../../../shared/schemas/ia'
import { propositionValide } from '../../unit/support/ia-fixtures'

// Étape 3 de l'inscription : le client renvoie le contenu (éventuellement modifié) de la génération. Ce gabarit relit la
// sortie de la génération reliée à la progression et construit le corps « personne qui valide sans rien changer », puis
// applique les modifications demandées.

export interface ServiceCorps {
  titre: string
  /** Chaîne vide = pas de description (le serveur la convertit en null). */
  description: string
  dureeMin: number | null
  actif: boolean
}

export interface OptionsEtape3 {
  /** Accroche prise parmi les propositions de la génération (défaut 1), ignorée si `accroche` est fournie. */
  accrocheIndex?: number
  accroche?: string
  presentation?: string
  /** Interrupteurs par position (défaut : actif, inactif, actif). */
  actifs?: readonly boolean[]
  /** Modifications par position, appliquées au service proposé. */
  modifs?: readonly (Partial<ServiceCorps> | undefined)[]
}

const ACTIFS_PAR_DEFAUT = [true, false, true] as const

/** Sortie de la génération reliée à la progression ; à défaut (aucune, en cours, purgée), la proposition de référence des fixtures. */
export async function sortieDe(userId: string) {
  const [progression] = await db.select().from(progressionsInscription).where(eq(progressionsInscription.userId, userId))
  if (!progression?.generationId) return propositionValide()
  const [generation] = await db.select().from(generationsIa).where(eq(generationsIa.id, progression.generationId))
  const lue = schemaPropositionRepli.safeParse(generation?.sortie)
  return lue.success ? lue.data : propositionValide()
}

export async function corpsEtape3(userId: string, options: OptionsEtape3 = {}): Promise<Record<string, unknown>> {
  const sortie = await sortieDe(userId)
  const actifs = options.actifs ?? ACTIFS_PAR_DEFAUT
  return {
    etape: 3,
    accroche: options.accroche ?? sortie.accroches[options.accrocheIndex ?? 1],
    presentation: options.presentation ?? 'Texte modifié par le professionnel.',
    services: sortie.services.map((service, i) => ({
      titre: service.titre,
      description: service.description ?? '',
      dureeMin: service.dureeMin,
      actif: actifs[i] ?? false,
      ...options.modifs?.[i],
    })),
  }
}
