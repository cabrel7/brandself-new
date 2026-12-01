// Liens « Ajouter à mon agenda » (pur, testable). Aucune donnée du visiteur : uniquement l'événement
// (service, professionnel, horaires, lieu) déjà public sur la vitrine.

export interface EvenementAgenda {
  service: string
  professionnel: string
  metier: string
  /** Lieu précis, sinon ville ; `null` quand aucun n'est renseigné. */
  lieu: string | null
  /** Instants ISO 8601 (UTC) de la réservation. */
  debut: string
  fin: string
}

export interface LiensAgenda {
  google: string
  outlook: string
}

const GOOGLE_AGENDA = 'https://calendar.google.com/calendar/render'
const OUTLOOK_AGENDA = 'https://outlook.live.com/calendar/0/deeplink/compose'

/** `2026-03-04T09:30:00.000Z` → `20260304T093000Z` (format attendu par Google Agenda). */
export function dateCompacteUtc(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) throw new RangeError(`Date invalide : ${iso}`)
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z').replace(/[-:]/g, '')
}

function dateIsoUtc(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) throw new RangeError(`Date invalide : ${iso}`)
  return date.toISOString()
}

function requete(parametres: Array<[string, string]>): string {
  return parametres
    .filter(([, valeur]) => valeur !== '')
    .map(([cle, valeur]) => `${cle}=${encodeURIComponent(valeur)}`)
    .join('&')
}

export function construireLiensAgenda(evenement: EvenementAgenda): LiensAgenda {
  const titre = `${evenement.service} – ${evenement.professionnel}`
  const details = `${evenement.professionnel}, ${evenement.metier}`
  const lieu = evenement.lieu ?? ''

  const google = requete([
    ['action', 'TEMPLATE'],
    ['text', titre],
    ['dates', `${dateCompacteUtc(evenement.debut)}/${dateCompacteUtc(evenement.fin)}`],
    ['details', details],
    ['location', lieu],
  ])
  const outlook = requete([
    ['path', '/calendar/action/compose'],
    ['rru', 'addevent'],
    ['subject', titre],
    ['startdt', dateIsoUtc(evenement.debut)],
    ['enddt', dateIsoUtc(evenement.fin)],
    ['location', lieu],
    ['body', details],
  ])

  return { google: `${GOOGLE_AGENDA}?${google}`, outlook: `${OUTLOOK_AGENDA}?${outlook}` }
}
