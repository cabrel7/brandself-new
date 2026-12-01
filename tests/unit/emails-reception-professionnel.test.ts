import { describe, expect, it } from 'vitest'
import { buildTransactionalEmail } from '../../server/services/emails/contenus'
import type { TransactionalEmailContent } from '../../server/services/emails/contenus'
import type { EmailMessage } from '../../server/services/emails/transport'

// Retour de test (préproduction) : les e-mails de réception destinés au professionnel et les e-mails de demande / rappel
// au visiteur partent en HTML + texte du même document (gabarit). Aucune base, aucun mock : le vrai rendu.

const SITE = 'https://jesuis.pro'
const PIEGE = '"><script>alert(1)</script><img src=x onerror=alert(1)>'
const MOT_INTERDIT = /\b(espaces?|blocs?|modules?|widgets?|sections?)\b/i

const VISITEUR = {
  nom: 'Marie Ndzi',
  email: 'marie.ndzi@exemple.test',
  telephone: '+237699000011',
  motif: `Douleur <thoracique> & "fatigue" ${PIEGE}`,
}

const BASE = {
  outboxId: '11111111-1111-4111-8111-111111111111',
  generatedAt: new Date('2026-07-10T06:00:00.000Z'),
  professionnelEmail: 'cabrel.pro@exemple.test',
  siteUrl: SITE,
  vitrine: {
    username: 'dr-cabrel',
    palette: 'sauge' as const,
    titre: 'dr',
    prenom: 'Cabrel',
    nom: 'Nguesso',
    metier: 'Cardiologue',
    ville: 'Douala',
    fuseau: 'Africa/Douala',
  },
  visiteur: VISITEUR,
}

const SERVICE = {
  titre: 'Consultation de cardiologie',
  dureeMin: 45,
  tarif: 'payant',
  prixMontant: 15_000,
  prixDevise: 'XAF',
  paiementInstructions: 'Orange Money au 699 00 00 11',
}

const RESERVATION = {
  id: '22222222-2222-4222-8222-222222222222',
  debut: new Date('2026-07-14T22:30:00.000Z'),
  fin: new Date('2026-07-14T23:15:00.000Z'),
  paiementChoisi: 'sur_place',
}

const MESSAGE = {
  id: '44444444-4444-4444-8444-444444444444',
  nom: VISITEUR.nom,
  email: VISITEUR.email,
  telephone: VISITEUR.telephone,
  sujet: 'question_avant_reservation' as const,
  texte: `Bonjour,\nÇa vous va le samedi <b>matin</b> ? ${PIEGE}\nMerci & à bientôt.`,
}

const reservationPro: TransactionalEmailContent = { ...BASE, type: 'reservation_professionnel_nouvelle', service: SERVICE, reservation: RESERVATION }
const demandePro: TransactionalEmailContent = { ...BASE, type: 'demande_professionnel_nouvelle', service: SERVICE, demande: { id: '33333333-3333-4333-8333-333333333333' } }
const demandeVisiteur: TransactionalEmailContent = { ...BASE, type: 'demande_visiteur_recue', service: SERVICE, demande: { id: '33333333-3333-4333-8333-333333333333' } }
const rappelVisiteur: TransactionalEmailContent = { ...BASE, type: 'reservation_visiteur_rappel', service: SERVICE, reservation: RESERVATION }
const messagePro: TransactionalEmailContent = { ...BASE, type: 'message_professionnel_nouvelle', message: MESSAGE }

interface Cas {
  libelle: string
  contenu: TransactionalEmailContent
  destinataire: string
  bouton: { libelle: string, href: string } | null
}

const CAS: readonly Cas[] = [
  { libelle: 'reservation_professionnel_nouvelle', contenu: reservationPro, destinataire: BASE.professionnelEmail, bouton: { libelle: 'Ouvrir mon agenda', href: `${SITE}/studio/agenda` } },
  { libelle: 'demande_professionnel_nouvelle', contenu: demandePro, destinataire: BASE.professionnelEmail, bouton: { libelle: 'Ouvrir mes messages', href: `${SITE}/studio/messages` } },
  { libelle: 'message_professionnel_nouvelle', contenu: messagePro, destinataire: BASE.professionnelEmail, bouton: { libelle: 'Ouvrir mes messages', href: `${SITE}/studio/messages` } },
  { libelle: 'demande_visiteur_recue', contenu: demandeVisiteur, destinataire: VISITEUR.email, bouton: null },
  { libelle: 'reservation_visiteur_rappel', contenu: rappelVisiteur, destinataire: VISITEUR.email, bouton: { libelle: 'Voir la vitrine', href: `${SITE}/dr-cabrel` } },
]

const hrefs = (message: EmailMessage): string[] => [...(message.html ?? '').matchAll(/\bhref="([^"]*)"/gi)].map((m) => m[1] as string)

describe.each(CAS)('e-mail $libelle (HTML + texte)', ({ contenu, destinataire, bouton }) => {
  it('should send an HTML part and a text part to the right recipient, with no attachment and no header', () => {
    const message = buildTransactionalEmail(contenu)

    expect(message.to).toBe(destinataire)
    expect(message.html).toMatch(/^<!DOCTYPE html>/)
    expect(message.text.length).toBeGreaterThan(0)
    // Le texte brut reprend tel quel ce que le visiteur a saisi (balises comprises, sans danger hors HTML) : le gabarit
    // lui-même, une fois ces saisies retirées, ne doit contenir aucune balise.
    const gabaritSeul = message.text.replaceAll(PIEGE, '').replaceAll('<thoracique>', '').replaceAll('<b>matin</b>', '')
    expect(gabaritSeul).not.toMatch(/<\/?[a-z][^>]*>/i)
    expect(message.attachments).toEqual([])
    expect(message.headers).toBeUndefined()
    expect(message.subject).not.toMatch(/[\r\n]/)
  })

  it('should only link absolute https URLs of the site (never localhost), each also readable in the text', () => {
    const message = buildTransactionalEmail(contenu)

    for (const href of hrefs(message)) {
      expect(href.startsWith(`${SITE}/`), href).toBe(true)
      expect(message.text, href).toContain(href)
    }
    expect(message.html).not.toContain('localhost')
    expect(message.text).not.toContain('localhost')
  })

  it('should link the right studio page or vitrine with the expected button label', () => {
    const message = buildTransactionalEmail(contenu)

    if (bouton === null) {
      expect(message.html).not.toContain('data-element="bouton"')
      return
    }
    expect(message.html).toContain('data-element="bouton"')
    expect(message.html).toMatch(new RegExp(`<a\\b[^>]*href="${bouton.href.replaceAll('.', '\\.')}"[^>]*>${bouton.libelle}</a>`))
    expect(message.text).toContain(`${bouton.href}`)
  })

  it('should add no unsubscribe link and no remote resource', () => {
    const { html, text } = buildTransactionalEmail(contenu)

    expect(`${html}\n${text}`).not.toMatch(/d[ée]sabonn|unsubscribe/i)
    expect(html).not.toMatch(/<img\b|<script\b|<link\b|<iframe\b|src="/i)
  })

  it('should use the vocabulary of the product (no « espace », « bloc », « module », « widget », « section »)', () => {
    const message = buildTransactionalEmail(contenu)
    const visible = `${message.subject}\n${message.text}`

    expect(visible).not.toMatch(MOT_INTERDIT)
    expect(message.html?.replaceAll(/<[^>]+>/g, ' ')).not.toMatch(MOT_INTERDIT)
  })
})

describe('e-mails de réception du professionnel : contenu et échappement', () => {
  it('should keep every piece of the former plain text for a new reservation', () => {
    const { text, subject } = buildTransactionalEmail(reservationPro)
    const lignes = text.split('\n')

    expect(subject).toBe('Nouvelle réservation reçue')
    expect(text).toContain('Vous avez reçu une nouvelle demande de réservation.')
    for (const ligne of [
      'Service : Consultation de cardiologie',
      'Professionnel : Dr Cabrel Nguesso',
      'Date : mardi 14 juillet 2026 à 23:30',
      'Durée : 45 minutes',
      'Lieu : Douala',
      'Règlement : sur place',
      'Instructions : Orange Money au 699 00 00 11',
      'Visiteur : Marie Ndzi',
      'Email : marie.ndzi@exemple.test',
      'Téléphone : +237699000011',
    ]) expect(lignes, ligne).toContain(ligne)
    expect(lignes.some((l) => l.startsWith('Tarif : 15'))).toBe(true)
    expect(text).toContain('Connectez-vous à votre studio pour la confirmer.')
    expect(text).toContain(`Motif :\n\n${VISITEUR.motif}`)
    expect(lignes).toContain('jesuis.pro')
  })

  it('should escape the reason typed by the visitor in the HTML and keep it verbatim in the text', () => {
    for (const contenu of [reservationPro, demandePro]) {
      const { html, text } = buildTransactionalEmail(contenu)

      expect(html).not.toContain('<script')
      expect(html).not.toContain('<img')
      expect(html).not.toContain('onerror=alert(1)>')
      expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
      expect(html).toContain('Douleur &lt;thoracique&gt; &amp; &quot;fatigue&quot;')
      expect(text).toContain(VISITEUR.motif)
    }
  })

  it('should escape the multi-line message of the visitor, joined by <br> in the HTML and verbatim in the text', () => {
    const { html, text, subject } = buildTransactionalEmail(messagePro)

    expect(subject).toBe('Nouveau message de Marie Ndzi — Une question avant de réserver')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('<b>matin</b>')
    expect(html).toContain('Bonjour,<br>Ça vous va le samedi &lt;b&gt;matin&lt;/b&gt;')
    expect(html).toContain('Merci &amp; à bientôt.')
    expect(text).toContain(MESSAGE.texte)
    expect(text).toContain('Vous avez reçu un nouveau message depuis votre vitrine.')
    expect(text).toContain('Vous pouvez répondre directement à votre visiteur depuis votre messagerie.')
  })

  it('should escape a visitor name, service title and city carrying HTML in the HTML part', () => {
    const contenu: TransactionalEmailContent = {
      ...reservationPro,
      visiteur: { ...VISITEUR, nom: '<img src=x onerror=alert(1)>' },
      service: { ...SERVICE, titre: '<b>Bilan</b>' },
    } as TransactionalEmailContent

    const { html } = buildTransactionalEmail(contenu)

    expect(html).not.toContain('<img')
    expect(html).not.toContain('<b>Bilan</b>')
    expect(html).toContain('&lt;b&gt;Bilan&lt;/b&gt;')
  })

  it('should omit the phone line and the reason when the visitor gave none', () => {
    const contenu: TransactionalEmailContent = { ...reservationPro, visiteur: { ...VISITEUR, telephone: null, motif: null } } as TransactionalEmailContent

    const { html, text } = buildTransactionalEmail(contenu)

    expect(text).not.toContain('Téléphone :')
    expect(text).not.toContain('Motif :')
    expect(html).not.toContain('Téléphone')
    expect(html).not.toContain('Motif')
    expect(html).not.toContain('data-element="texteSaisi"')
  })

  it('should be written to the professional by the platform (not under the name of the vitrine)', () => {
    for (const contenu of [reservationPro, demandePro, messagePro]) {
      const { html, text } = buildTransactionalEmail(contenu)

      expect(html).not.toContain('Envoyé via')
      expect(text.endsWith('désactivé.')).toBe(true)
      expect(text).toContain('\njesuis.pro\n')
    }
  })
})

describe('e-mails de demande et de rappel au visiteur : contenu', () => {
  it('should keep the former text of the visitor demand receipt, under the name of the professional', () => {
    const { html, text, subject, to } = buildTransactionalEmail(demandeVisiteur)

    expect(to).toBe(VISITEUR.email)
    expect(subject).toBe('Votre demande a bien été reçue')
    expect(text).toContain('Votre demande a bien été transmise au professionnel.')
    expect(text).toContain('Service : Consultation de cardiologie')
    expect(text).toContain('Professionnel : Dr Cabrel Nguesso')
    expect(text).toContain('Ville : Douala')
    expect(text).toContain('Vous recevrez sa réponse directement.')
    expect(text).toContain('À bientôt,')
    expect(text).toContain('Envoyé via jesuis.pro')
    expect(html).toContain('Cardiologue')
    // Minimisation : le visiteur ne retrouve ni son téléphone ni son motif.
    for (const secret of [VISITEUR.telephone, 'thoracique']) {
      expect(text).not.toContain(secret)
      expect(html).not.toContain(secret)
    }
  })

  it('should keep the visitor reminder free of the phone number, the reason and the e-mail, in HTML and text', () => {
    const { html, text, headers } = buildTransactionalEmail(rappelVisiteur)

    for (const secret of [VISITEUR.telephone, 'thoracique', VISITEUR.email]) {
      expect(text).not.toContain(secret)
      expect(html).not.toContain(secret)
    }
    expect(headers).toBeUndefined()
  })
})
