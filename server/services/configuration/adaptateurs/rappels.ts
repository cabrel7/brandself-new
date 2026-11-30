// Adaptateur « rappels » (R1 D1) : une seule clé, `abonnement` (CHECK `configuration_versions_rappels_cle_check`, migration
// 0037). Le schéma strict vérifie déjà la forme, l'ordre et l'écart des jours. Aucune cohérence avec `abonnement.grace_jours`
// à l'écriture : les paliers de grâce sont calculés à chaque passage du planificateur (`paliersGraceEffectifs`), donc pas
// d'aperçu d'impact (un changement ne touche que les rappels posés ensuite).
import { VERSION_CATEGORIE_PAR_TYPE } from '../../../../shared/admin'
import { RAPPELS_CLE_CONFIG } from '../../../../shared/rappels-abonnement'
import { schemaValeursRappels } from '../../../../shared/schemas/admin-versions'
import type { ValeursRappels } from '../../../../shared/schemas/admin-versions'
import { ValidationError } from '../../../exceptions/http'
import type { AdaptateurVersion } from './types'

export const adaptateurRappels: AdaptateurVersion<ValeursRappels> = {
  type: 'rappels',
  categorie: VERSION_CATEGORIE_PAR_TYPE.rappels,
  schemaValeurs: schemaValeursRappels,
  validerCoherence(_tx, cle) {
    return cle === RAPPELS_CLE_CONFIG ? Promise.resolve() : Promise.reject(new ValidationError({ cle: ['Réglage de rappels inconnu.'] }))
  },
}
