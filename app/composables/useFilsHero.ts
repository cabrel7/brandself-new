// Hero d'Explorer : quatre faisceaux de fils fins qui ondulent par bruit et se croisent en nœuds qui dérivent, sur toute la largeur.
// Canvas 2D, côté client seulement (rien au rendu serveur : le texte du hero reste lisible sans JavaScript). 30 images par seconde
// au plus (moins sur mobile, où l'animation se fige après quelques secondes), pause hors écran (IntersectionObserver) et onglet caché, image fixe si `prefers-reduced-motion`. Les fils sont retirés
// sous chaque ligne de texte marquée `data-masque` (masque flou) : contraste AA dans le pire cas.
import { onBeforeUnmount, watch } from 'vue'
import type { Ref } from 'vue'
import { COULEURS_REPLI, FAISCEAUX_HERO, FILS_HERO, creerAlea, creerBruit, hexVersRgb, lisse, rgba } from '~/utils/explorer-hero'
import type { CleCouleurFil, PointRelatif, ReglageFaisceau, Rgb } from '~/utils/explorer-hero'

interface Fil {
  /** Position dans le faisceau, de -1 à 1. */
  decalage: number
  phase: number
  couleur: number
  graisse: number
}

interface Faisceau {
  reglage: ReglageFaisceau
  fils: Fil[]
  nx: number
  ny: number
}

interface ZoneTexte {
  x: number
  y: number
  w: number
  h: number
  force: number
}

const REGLAGE_VITESSE_MS = 1000
const PAS_MIN_PX = 10
const PAS_MOBILE_PX = 20
const MARGE_MASQUE_BUREAU = 28
const MARGE_MASQUE_MOBILE = 18
const FLOU_MASQUE_BUREAU = 20
const FLOU_MASQUE_MOBILE = 14
const DECALAGE_OMBRE = 400
const DUREE_SUIVI_POINTEUR = 4
const TEMPS_MIN_DEPART = 7
const TEMPS_ALEA_DEPART = 50

export function useFilsHero(canvas: Ref<HTMLCanvasElement | null>, onPret: () => void): void {
  let ctx: CanvasRenderingContext2D | null = null
  let hero: HTMLElement | null = null
  let champ: HTMLInputElement | null = null
  let formulaire: HTMLElement | null = null
  let masque: HTMLCanvasElement | null = null
  let mctx: CanvasRenderingContext2D | null = null
  let largeur = 0
  let hauteur = 0
  let densite = 1
  let mobile = false
  let demarre = false
  let detruit = false
  let visible = false
  let enCours = false
  let raf = 0
  let precedent = 0
  /** Temps d'animation déjà joué (s) : borné sur mobile. */
  let joue = 0
  let attente = 0
  let pointeur: PointRelatif | null = null
  let attire: PointRelatif | null = null
  let dernierMouvement = -1e9
  let impulsion = 0
  const nettoyages: Array<() => void> = []

  const alea = creerAlea(Math.floor(Math.random() * 2147483647))
  const bruit = creerBruit(alea)
  const bruit2 = (x: number): number => bruit(x) * 0.7 + bruit(x * 2.13 + 31.7) * 0.3
  let t = TEMPS_MIN_DEPART + alea() * TEMPS_ALEA_DEPART

  const couleurs: Record<CleCouleurFil, Rgb> = { ...COULEURS_REPLI }
  const faisceaux: Faisceau[] = FAISCEAUX_HERO.map((reglage) => ({
    reglage,
    nx: reglage.noeud[0],
    ny: reglage.noeud[1],
    fils: Array.from({ length: reglage.nombre }, (_, i): Fil => ({
      decalage: (i / (reglage.nombre - 1)) * 2 - 1 + (alea() - 0.5) * 0.04,
      phase: alea() * 400,
      couleur: Math.floor(alea() * reglage.couleurs.length),
      graisse: alea() < 0.12 ? 1.1 : 0.7,
    })),
  }))

  const mouvementReduit = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

  function lireCouleurs(): void {
    const style = getComputedStyle(document.documentElement)
    for (const cle of Object.keys(FILS_HERO.couleurs) as CleCouleurFil[]) {
      const lue = hexVersRgb(style.getPropertyValue(FILS_HERO.couleurs[cle]))
      if (lue) couleurs[cle] = lue
    }
  }

  function base(f: Faisceau): PointRelatif {
    return mobile ? f.reglage.noeudMobile : f.reglage.noeud
  }

  /** Zones de texte réelles (une par ligne) à estomper, avec leur force. */
  function zonesTexte(): ZoneTexte[] {
    if (!hero) return []
    const hr = hero.getBoundingClientRect()
    const zones: ZoneTexte[] = []
    const ajouter = (r: DOMRect, force: number): void => {
      if (r.width > 0 && r.height > 0) zones.push({ x: r.left - hr.left, y: r.top - hr.top, w: r.width, h: r.height, force })
    }
    for (const element of hero.querySelectorAll<HTMLElement>('[data-masque]')) {
      const cle = element.dataset.masque as keyof typeof FILS_HERO.masques | undefined
      const force = cle ? FILS_HERO.masques[cle] : undefined
      if (force === undefined) continue
      if (cle === 'surtitre') {
        ajouter(element.getBoundingClientRect(), force)
        continue
      }
      const plage = document.createRange()
      plage.selectNodeContents(element)
      for (const rect of plage.getClientRects()) ajouter(rect, force)
    }
    return zones
  }

  function construireMasque(): void {
    if (!masque || !mctx) return
    mctx.setTransform(1, 0, 0, 1, 0, 0)
    mctx.clearRect(0, 0, masque.width, masque.height)
    const decalage = masque.width + DECALAGE_OMBRE
    const marge = (mobile ? MARGE_MASQUE_MOBILE : MARGE_MASQUE_BUREAU) * densite
    mctx.shadowBlur = (mobile ? FLOU_MASQUE_MOBILE : FLOU_MASQUE_BUREAU) * densite
    mctx.shadowOffsetX = decalage
    mctx.fillStyle = 'black'
    for (const zone of zonesTexte()) {
      mctx.shadowColor = `rgba(0,0,0,${zone.force})`
      mctx.fillRect(zone.x * densite - marge - decalage, zone.y * densite - marge, zone.w * densite + marge * 2, zone.h * densite + marge * 2)
    }
    mctx.shadowColor = 'transparent'
  }

  function mesurer(): void {
    const cv = canvas.value
    if (!cv || !hero || !masque) return
    const rect = hero.getBoundingClientRect()
    largeur = Math.max(1, Math.round(rect.width))
    hauteur = Math.max(1, Math.round(rect.height))
    const etaitMobile = mobile
    mobile = largeur < FILS_HERO.largeurMobile
    densite = Math.min(window.devicePixelRatio || 1, mobile ? FILS_HERO.densiteMaxMobile : FILS_HERO.densiteMax)
    if (mobile !== etaitMobile) {
      for (const f of faisceaux) [f.nx, f.ny] = base(f)
    }
    cv.width = masque.width = Math.round(largeur * densite)
    cv.height = masque.height = Math.round(hauteur * densite)
    construireMasque()
  }

  /** Point où le nœud principal est attiré quand on saisit : à droite du champ (en dessous sur mobile). */
  function cibleChamp(): PointRelatif | null {
    if (!hero || !formulaire) return null
    const hr = hero.getBoundingClientRect()
    const r = formulaire.getBoundingClientRect()
    return mobile
      ? [(r.left + r.width * 0.5 - hr.left) / largeur, (r.bottom + 28 - hr.top) / hauteur]
      : [(r.right + 70 - hr.left) / largeur, (r.top + r.height / 2 - hr.top) / hauteur]
  }

  function mettreAJourNoeuds(dt: number): void {
    faisceaux.forEach((f, j) => {
      const [bx0, by0] = base(f)
      const bx = bx0 + 0.12 * bruit(t * 0.11 + j * 50)
      const by = by0 + (mobile ? 0.025 : 0.16) * bruit(t * 0.09 + j * 50 + 20)
      let cible: PointRelatif = [bx, by]
      if (j === 0 && attire) cible = attire
      else if (j === 0 && pointeur && t - dernierMouvement < DUREE_SUIVI_POINTEUR) cible = pointeur
      else if (j === 1 && attire) cible = [bx * 0.6 + attire[0] * 0.4, by * 0.6 + attire[1] * 0.4]
      const k = 1 - Math.pow(1 - (j === 0 ? 0.045 : 0.03), dt * FILS_HERO.imagesParSeconde)
      f.nx += (cible[0] - f.nx) * k
      f.ny += (cible[1] - f.ny) * k
    })
  }

  const X: number[] = []
  const Centre: number[] = []
  const Ecart: number[] = []
  const Torsion: number[] = []

  function dessiner(): void {
    const cv = canvas.value
    if (!ctx || !cv || !masque) return
    const g = ctx
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalCompositeOperation = 'source-over'
    g.clearRect(0, 0, cv.width, cv.height)
    g.setTransform(densite, 0, 0, densite, 0, 0)
    const pas = mobile ? PAS_MOBILE_PX : Math.max(PAS_MIN_PX, largeur / 130)
    // `number` explicite : sans lui TypeScript fige le type sur les deux constantes littérales et refuse la part du 3e faisceau.
    let part: number = mobile ? FILS_HERO.partMobile : FILS_HERO.partBureau
    faisceaux.forEach((f, j) => {
      const r = f.reglage
      if (mobile && j >= 2) part = FILS_HERO.partMobileTroisieme
      const xd = (r.depart[0] + 0.03 * bruit(t * 0.05 + j * 9)) * largeur
      const yd = (r.depart[1] + 0.18 * bruit(t * 0.07 + j * 9 + 3)) * hauteur
      const xa = r.arrivee[0] * largeur
      const ya = (r.arrivee[1] + 0.22 * bruit(t * 0.07 + j * 9 + 6)) * hauteur
      const nx = Math.min(Math.max(f.nx * largeur, xd + 40), xa - 40)
      const ny = f.ny * hauteur
      const eD = (r.ecartDepart + 0.14 * bruit(t * 0.08 + j * 13)) * hauteur
      const eA = (r.ecartArrivee + 0.12 * bruit(t * 0.08 + j * 13 + 5)) * hauteur
      const eN = (3 + 4 * (0.5 + 0.5 * bruit(t * 0.3 + j))) * (1 - 0.75 * impulsion)
      const amplitude = (mobile ? 0.13 : 0.23) * hauteur
      let m = 0
      for (let x = xd; x <= xa + pas; x += pas, m += 1) {
        const gauche = x <= nx
        const k = Math.min(Math.max(gauche ? (x - xd) / (nx - xd) : (x - nx) / (xa - nx), 0), 1)
        const c = gauche ? yd + (ny - yd) * lisse(k) : ny + (ya - ny) * lisse(k)
        const d = gauche ? 1 - k : k
        const enveloppe = Math.min(1, d * 2.4)
        X[m] = x
        Centre[m] = c + amplitude * enveloppe * bruit2((x / largeur) * 2.6 + t * 0.15 + j * 17)
        Ecart[m] = eN + ((gauche ? eD : eA) - eN) * Math.pow(d, 1.3)
        Torsion[m] = Math.cos(Math.PI * 0.95 * bruit((x / largeur) * 1.8 + t * 0.08 + j * 23))
      }
      const nombre = Math.round(r.nombre * part)
      const groupes: Fil[][] = r.couleurs.map(() => [])
      for (let i = 0; i < nombre; i += 1) {
        const fil = f.fils[Math.floor(i / part) % r.nombre]
        if (fil) groupes[fil.couleur]?.push(fil)
      }
      g.lineWidth = FILS_HERO.epaisseurFil
      groupes.forEach((groupe, b) => {
        const cle = r.couleurs[b]
        if (!groupe.length || !cle) return
        g.beginPath()
        for (const fil of groupe) {
          for (let p = 0; p < m; p += 1) {
            const w = Ecart[p] ?? 0
            const xp = X[p] ?? 0
            const y = (Centre[p] ?? 0) + fil.decalage * w * (Torsion[p] ?? 1) + w * 0.2 * bruit((xp / largeur) * 3.1 + fil.phase + t * 0.35)
            if (p === 0) g.moveTo(xp, y)
            else g.lineTo(xp, y)
          }
        }
        g.strokeStyle = rgba(couleurs[cle], r.alpha)
        g.stroke()
      })
      // Lueur au nœud ; le nœud principal porte aussi un anneau et un point.
      const lueur = g.createRadialGradient(nx, ny, 0, nx, ny, 70 + 40 * impulsion)
      lueur.addColorStop(0, rgba(couleurs.rose, 0.26 + 0.25 * impulsion))
      lueur.addColorStop(1, rgba(couleurs.rose, 0))
      g.fillStyle = lueur
      g.beginPath()
      g.arc(nx, ny, 110, 0, Math.PI * 2)
      g.fill()
      if (j === 0) {
        g.strokeStyle = rgba(couleurs.rose, 0.18)
        g.lineWidth = 1
        g.beginPath()
        g.arc(nx, ny, 22 + 6 * impulsion, 0, Math.PI * 2)
        g.stroke()
        g.fillStyle = rgba(couleurs.f1, 1)
        g.beginPath()
        g.arc(nx, ny + 1, 3.5, 0, Math.PI * 2)
        g.fill()
      }
    })
    // Estompage sous le texte.
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalCompositeOperation = 'destination-out'
    g.drawImage(masque, 0, 0)
    g.globalCompositeOperation = 'source-over'
  }

  function imageFixe(): void {
    mettreAJourNoeuds(0)
    dessiner()
  }

  const pasImage = (): number => REGLAGE_VITESSE_MS / (mobile ? FILS_HERO.imagesParSecondeMobile : FILS_HERO.imagesParSeconde)
  const termine = (): boolean => mobile && joue >= FILS_HERO.dureeMobileSecondes

  function boucle(maintenant: number): void {
    raf = 0
    if (!visible || document.hidden || mouvementReduit() || termine()) {
      enCours = false
      return
    }
    raf = requestAnimationFrame(boucle)
    const ecoule = maintenant - precedent
    if (ecoule < pasImage() - 1) return
    const dt = Math.min(ecoule / REGLAGE_VITESSE_MS, FILS_HERO.pasMaxSecondes)
    precedent = maintenant
    t += dt
    joue += dt
    impulsion = Math.max(0, impulsion - dt * 1.4)
    mettreAJourNoeuds(dt)
    dessiner()
  }

  function lancer(): void {
    if (enCours || mouvementReduit() || termine()) return
    enCours = true
    precedent = performance.now() - pasImage()
    raf = requestAnimationFrame(boucle)
  }

  function surVisibilite(): void {
    if (visible && !document.hidden) lancer()
  }

  function surMouvement(): void {
    if (mouvementReduit()) {
      cancelAnimationFrame(raf)
      raf = 0
      enCours = false
      imageFixe()
    } else surVisibilite()
  }

  function surTaille(): void {
    if (detruit) return
    window.clearTimeout(attente)
    attente = window.setTimeout(() => {
      mesurer()
      if (mouvementReduit() || !enCours) imageFixe()
    }, 120)
  }

  function demarrer(): void {
    if (demarre) return
    const cv = canvas.value
    hero = cv?.parentElement ?? null
    ctx = cv?.getContext('2d') ?? null
    masque = document.createElement('canvas')
    mctx = masque.getContext('2d')
    if (!cv || !hero || !ctx || !mctx) return
    demarre = true
    champ = hero.querySelector<HTMLInputElement>('input[name="q"]')
    formulaire = hero.querySelector<HTMLElement>('form[role="search"]')
    lireCouleurs()
    mesurer()
    imageFixe()
    onPret()

    const redim = new ResizeObserver(surTaille)
    redim.observe(hero)
    const vue = new IntersectionObserver((entrees) => {
      visible = entrees.some((entree) => entree.isIntersecting)
      if (visible) {
        if (mouvementReduit()) imageFixe()
        else lancer()
      }
    })
    vue.observe(hero)
    const mouvement = window.matchMedia('(prefers-reduced-motion: reduce)')
    const auPointeur = (e: PointerEvent): void => {
      if (mouvementReduit() || !hero) return
      const r = hero.getBoundingClientRect()
      pointeur = [(e.clientX - r.left) / largeur, (e.clientY - r.top) / hauteur]
      dernierMouvement = t
    }
    const quittePointeur = (): void => { pointeur = null }
    const auFocus = (): void => { attire = cibleChamp() }
    const auFlou = (): void => { attire = null }
    const aLaSaisie = (): void => {
      attire = cibleChamp()
      impulsion = 1
    }
    hero.addEventListener('pointermove', auPointeur)
    hero.addEventListener('pointerleave', quittePointeur)
    champ?.addEventListener('focus', auFocus)
    champ?.addEventListener('blur', auFlou)
    champ?.addEventListener('input', aLaSaisie)
    document.addEventListener('visibilitychange', surVisibilite)
    mouvement.addEventListener('change', surMouvement)
    // Les polices changent la largeur des lignes : le masque se recalcule quand elles sont prêtes.
    void document.fonts?.ready.then(surTaille)
    const cible = hero
    const cibleChampSaisie = champ
    nettoyages.push(
      () => redim.disconnect(),
      () => vue.disconnect(),
      () => cible.removeEventListener('pointermove', auPointeur),
      () => cible.removeEventListener('pointerleave', quittePointeur),
      () => cibleChampSaisie?.removeEventListener('focus', auFocus),
      () => cibleChampSaisie?.removeEventListener('blur', auFlou),
      () => cibleChampSaisie?.removeEventListener('input', aLaSaisie),
      () => document.removeEventListener('visibilitychange', surVisibilite),
      () => mouvement.removeEventListener('change', surMouvement),
    )
  }

  // Le canvas n'existe qu'après le montage du composant (client seulement) : on s'attache à son apparition.
  watch(canvas, (element) => {
    if (element) demarrer()
  }, { flush: 'post' })

  onBeforeUnmount(() => {
    detruit = true
    cancelAnimationFrame(raf)
    window.clearTimeout(attente)
    for (const nettoyer of nettoyages) nettoyer()
    nettoyages.length = 0
    demarre = false
    enCours = false
  })
}
