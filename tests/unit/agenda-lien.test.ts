import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { buildAgendaIcsUrl, signAgendaIcsToken, verifyAgendaIcsToken } from '../../server/utils/agenda-lien'
import { AGENDA_ICS_JETON_VALIDITE_HEURES } from '../../shared/agenda'
import { HEURE_MS } from '../../shared/temps'

const MAINTENANT = new Date('2026-11-02T06:00:00.000Z')
const ID = randomUUID()

function falsifierCharge(jeton: string, remplacement: string): string {
  const [, signature] = jeton.split('.')
  return `${Buffer.from(remplacement, 'utf8').toString('base64url')}.${signature}`
}

describe('jeton du lien d’agenda', () => {
  it('should accept a fresh token and return the reservation id', () => {
    const jeton = signAgendaIcsToken(ID, MAINTENANT)
    expect(verifyAgendaIcsToken(jeton, MAINTENANT)).toBe(ID)
    expect(verifyAgendaIcsToken(jeton, new Date(MAINTENANT.getTime() + (AGENDA_ICS_JETON_VALIDITE_HEURES - 1) * HEURE_MS))).toBe(ID)
  })

  it('should reject an expired token', () => {
    const jeton = signAgendaIcsToken(ID, MAINTENANT)
    const apres = new Date(MAINTENANT.getTime() + AGENDA_ICS_JETON_VALIDITE_HEURES * HEURE_MS + 2_000)
    expect(verifyAgendaIcsToken(jeton, apres)).toBeNull()
  })

  it('should reject a tampered payload or signature', () => {
    const jeton = signAgendaIcsToken(ID, MAINTENANT)
    const autre = randomUUID()
    const expiration = Math.floor(MAINTENANT.getTime() / 1000) + 10 * 24 * 3600
    expect(verifyAgendaIcsToken(falsifierCharge(jeton, `${autre}.${expiration}`), MAINTENANT)).toBeNull()
    const [charge, signature] = jeton.split('.')
    const alteree = `${signature!.slice(0, -3)}${signature!.endsWith('AAA') ? 'BBB' : 'AAA'}`
    expect(verifyAgendaIcsToken(`${charge}.${alteree}`, MAINTENANT)).toBeNull()
  })

  it('should reject a token whose signature was not produced by our key', () => {
    const charge = Buffer.from(`${ID}.9999999999`, 'utf8').toString('base64url')
    expect(verifyAgendaIcsToken(`${charge}.${'A'.repeat(43)}`, MAINTENANT)).toBeNull()
  })

  it.each([undefined, null, 42, '', 'abc', 'a.b', 'x.y.z', ['a.b'], {}, `${'A'.repeat(300)}.${'A'.repeat(43)}`])(
    'should reject the malformed value %j',
    (valeur) => {
      expect(verifyAgendaIcsToken(valeur, MAINTENANT)).toBeNull()
    },
  )

  it('should build a relative same-origin URL carrying a verifiable token', () => {
    const url = buildAgendaIcsUrl('dr-cabrel', ID, MAINTENANT)
    expect(url.startsWith('/api/public/dr-cabrel/confirmation/agenda.ics?t=')).toBe(true)
    expect(verifyAgendaIcsToken(url.split('?t=')[1], MAINTENANT)).toBe(ID)
  })

  it('should not leak the id in clear text', () => {
    expect(signAgendaIcsToken(ID, MAINTENANT)).not.toContain(ID)
  })
})
