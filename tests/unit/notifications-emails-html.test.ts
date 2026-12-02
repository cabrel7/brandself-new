import { describe, expect, it } from 'vitest'
import { buildTransactionalEmail } from '../../server/services/emails/contenus'
import type { TransactionalEmailContent } from '../../server/services/emails/contenus'
import { LIST_UNSUBSCRIBE_POST_VALEUR } from '../../shared/notifications'

// Les quatre e-mails qui étaient en texte seul (journée, résumé de la semaine, rappel d'abonnement, paiement confirmé)
// sont rendus par le gabarit : HTML et texte du même document. Les saisies (nom de service, de visiteur) sont échappées
// en HTML, restent verbatim dans le texte ; chaque lien est absolu en https et lisible dans le texte.

const SITE = 'https://jesuis.pro'
const JETON = 'v1.eyJ1IjoiYSIsInAiOiJlbWFpbF9oZWJkbyIsImUiOjF9.c2lnbmF0dXJlLWRlLXRlc3QtMDEyMzQ1Njc4OTAxMjM0NQ'
const SCRIPT = '<script>alert(1)</script>'
const BALISES = /<\/?[a-z][^>]*>/i

type Message = ReturnType<typeof buildTransactionalEmail>

const commun = {
  outboxId: '11111111-1111-4111-8111-111111111111',
  generatedAt: new Date('2026-11-10T06:00:00.000Z'),
  destinataire: 'cabrel.pro@exemple.test',
  prenom: 'Cabrel',
  fuseau: 'Africa/Douala',
  siteUrl: SITE,
}

function journee(service = 'Bilan', visiteur = 'Paul Ewane'): Message {
  const contenu: TransactionalEmailContent = {
    ...commun,
    jetonDesabonnement: JETON,
    type: 'utilisateur_rappel_journee',
    jour: new Date('2026-11-10T06:00:00.000Z'),
    rendezVous: [{ debut: new Date('2026-11-10T12:00:00.000Z'), service, visiteur, statut: 'en_attente' }],
  }
  return buildTransactionalEmail(contenu)
}

function resume(activite: boolean): Message {
  const contenu: TransactionalEmailContent = {
    ...commun,
    jetonDesabonnement: JETON,
    type: 'utilisateur_resume_hebdo',
    periode: { debut: new Date('2026-10-25T23:00:00.000Z'), fin: new Date('2026-11-01T23:00:00.000Z') },
    compteurs: { reservations: activite ? 3 : 0, demandes: 0, messages: 0, rendezVousSemaine: 0, visites: null, clics: null },
    suggestion: { titre: 'Ajoutez un service', texte: 'Présentez ce que vous proposez.', chemin: '/studio/services/nouveau' },
  }
  return buildTransactionalEmail(contenu)
}

function rappel(): Message {
  return buildTransactionalEmail({ ...commun, type: 'abonnement_rappel', jours: 3, expireLe: new Date('2026-12-31T23:00:00.000Z'), periodeMois: 3 })
}

function paiement(moyenLibelle: string | null = 'MTN MoMo'): Message {
  return buildTransactionalEmail({
    ...commun,
    type: 'paiement_confirme',
    reference: '55555555-5555-4555-8555-555555555555',
    referenceFournisseur: 'KPAY-REF-001',
    montant: 4_800_000,
    devise: 'XAF',
    periodeMois: 3,
    moyenLibelle,
    telephoneMasque: '+237 6•• ••• •89',
    nouvelleEcheance: new Date('2026-12-31T23:00:00.000Z'),
  })
}

function hrefs(html: string): string[] {
  return [...html.matchAll(/\bhref="([^"]*)"/gi)].map((m) => m[1] as string)
}

const CAS: Array<[string, () => Message]> = [
  ['utilisateur_rappel_journee', () => journee()],
  ['utilisateur_resume_hebdo (activité)', () => resume(true)],
  ['utilisateur_resume_hebdo (sans activité)', () => resume(false)],
  ['abonnement_rappel', rappel],
  ['paiement_confirme', () => paiement()],
]

describe.each(CAS)('%s rendu par le gabarit', (_nom, construire) => {
  it('should send a full HTML document next to a plain text without tags', () => {
    const message = construire()

    expect(message.html).toMatch(/^<!DOCTYPE html>/)
    expect(message.html).not.toMatch(/<img\b|<script\b/i)
    expect(message.text.length).toBeGreaterThan(0)
    expect(message.text).not.toMatch(BALISES)
    expect(message.attachments).toEqual([])
  })

  it('should only use absolute https links, each of them also readable in the text', () => {
    const message = construire()
    const liens = hrefs(message.html ?? '')

    expect(liens.length).toBeGreaterThan(0)
    for (const lien of liens) {
      expect(lien.startsWith('https://')).toBe(true)
      expect(lien).not.toContain('localhost')
      expect(message.text).toContain(lien)
    }
  })

  it('should not hard-code any color outside the palette tokens (no raw named color, no rgb())', () => {
    expect(construire().html).not.toMatch(/\brgba?\(|\b(?:color|background(?:-color)?):\s*(?:red|blue|green|black|white)\b/i)
  })
})

describe('utilisateur_rappel_journee (HTML)', () => {
  it('should open the agenda from a button pointing at /studio/agenda', () => {
    const message = journee()

    expect(hrefs(message.html ?? '')).toContain(`${SITE}/studio/agenda`)
    expect(message.html).toContain('Ouvrir mon agenda')
    expect(message.text).toContain(`Le détail est dans votre agenda : ${SITE}/studio/agenda`)
  })

  it('should list the appointment with time, service, visitor and the « à confirmer » mention in both parts', () => {
    const { html, text } = journee()

    expect(text).toContain('• 13:00 — Bilan — Paul Ewane (à confirmer)')
    expect(html).toContain('13:00 — Bilan — Paul Ewane (à confirmer)')
  })

  it('should escape a service or visitor name carrying markup in the HTML and keep it verbatim in the text', () => {
    const { html, text } = journee(`Bilan ${SCRIPT}`, `<b>Paul</b> & "Fils"`)

    expect(html).not.toContain(SCRIPT)
    expect(html).not.toContain('<b>Paul</b>')
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).toContain('&lt;b&gt;Paul&lt;/b&gt; &amp; &quot;Fils&quot;')
    expect(text).toContain(`Bilan ${SCRIPT}`)
  })

  it('should carry the unsubscribe link and the account link in the footer, plus the RFC 8058 headers', () => {
    const message = journee()
    const liens = hrefs(message.html ?? '')

    expect(liens).toContain(`${SITE}/desabonnement?jeton=${JETON}`)
    expect(liens).toContain(`${SITE}/studio/compte`)
    expect(message.headers?.['List-Unsubscribe']).toBe(`<${SITE}/api/public/desabonnement?jeton=${JETON}>`)
    expect(message.headers?.['List-Unsubscribe-Post']).toBe(LIST_UNSUBSCRIBE_POST_VALEUR)
  })
})

describe('utilisateur_resume_hebdo (HTML)', () => {
  it('should link the studio from a button and keep the unsubscribe link and headers (week with activity)', () => {
    const message = resume(true)
    const liens = hrefs(message.html ?? '')

    expect(liens).toContain(`${SITE}/studio`)
    expect(message.html).toContain('Ouvrir mon studio')
    expect(message.html).toContain('Réservations reçues : 3')
    expect(liens).toContain(`${SITE}/desabonnement?jeton=${JETON}`)
    expect(message.headers?.['List-Unsubscribe']).toBeTruthy()
  })

  it('should send the single suggestion with a button to its page (week without activity)', () => {
    const message = resume(false)

    expect(hrefs(message.html ?? '')).toContain(`${SITE}/studio/services/nouveau`)
    expect(message.html).toContain('Ajoutez un service')
    expect(message.text).toContain(`${SITE}/studio/services/nouveau`)
    expect(message.headers?.['List-Unsubscribe-Post']).toBe(LIST_UNSUBSCRIBE_POST_VALEUR)
  })

  it('should escape the suggestion title and text', () => {
    const message = buildTransactionalEmail({
      ...commun,
      jetonDesabonnement: JETON,
      type: 'utilisateur_resume_hebdo',
      periode: { debut: new Date('2026-10-25T23:00:00.000Z'), fin: new Date('2026-11-01T23:00:00.000Z') },
      compteurs: { reservations: 0, demandes: 0, messages: 0, rendezVousSemaine: 0, visites: null, clics: null },
      suggestion: { titre: `T ${SCRIPT}`, texte: `X ${SCRIPT}`, chemin: null },
    })

    expect(message.html).not.toContain(SCRIPT)
    expect(message.html).toContain('&lt;script&gt;')
  })
})

describe('abonnement_rappel (HTML, message de service)', () => {
  it('should offer a button to the subscription page and carry NO unsubscribe link nor header', () => {
    const message = rappel()

    expect(hrefs(message.html ?? '')).toEqual([`${SITE}/studio/compte?periode=3#abonnement`])
    expect(message.html).toContain('Renouveler mon abonnement')
    expect(message.html).not.toMatch(/desabonnement/i)
    expect(message.text).not.toMatch(/desabonnement/i)
    expect(message.headers).toBeUndefined()
  })

  it('should keep every sentence of the former text', () => {
    const { text } = rappel()

    expect(text).toContain("Votre abonnement jesuis.pro est actif jusqu'au 31 décembre 2026 inclus.")
    expect(text).toContain("Il ne se renouvelle pas automatiquement : rien n'est prélevé sans votre accord.")
    expect(text).toContain('Pour le prolonger, renouvelez-le depuis votre studio :')
    expect(text).toContain('Si vous ne le renouvelez pas')
    expect(text).toContain("C'est un message de service : il ne peut pas être désactivé.")
  })
})

describe('paiement_confirme (HTML, message de service)', () => {
  it('should show the receipt lines in both parts, with a button to the subscription page and NO unsubscribe', () => {
    const message = paiement()

    for (const ligne of ['Montant : 4 800 000 FCFA', 'Période : 3 mois', 'Moyen de paiement : MTN MoMo', 'Numéro : +237 6•• ••• •89', 'Référence : 55555555-5555-4555-8555-555555555555', "Référence de l'opérateur : KPAY-REF-001", "Nouvelle échéance : jusqu'au 31 décembre 2026 inclus"]) {
      expect(message.text).toContain(ligne)
    }
    expect(message.html).toContain('4 800 000 FCFA')
    expect(message.html).toContain('KPAY-REF-001')
    expect(message.text).toContain("Ce récapitulatif n'est pas une facture.")
    expect(hrefs(message.html ?? '')).toEqual([`${SITE}/studio/compte#abonnement`])
    expect(message.html).not.toMatch(/desabonnement/i)
    expect(message.headers).toBeUndefined()
  })

  it('should escape the payment method label in the HTML', () => {
    const message = paiement(`Mobile ${SCRIPT}`)

    expect(message.html).not.toContain(SCRIPT)
    expect(message.html).toContain('Mobile &lt;script&gt;alert(1)&lt;/script&gt;')
    expect(message.text).toContain(`Mobile ${SCRIPT}`)
  })
})
