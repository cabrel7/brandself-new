// Hero d'Explorer : « les fils qui se rejoignent ». Des fils fins partent de tout le bord gauche, se resserrent vers un point
// lumineux qui dérive lentement, puis repartent. Canvas 2D, côté client seulement (rien au rendu serveur : le titre reste le LCP).
// Pause hors écran (IntersectionObserver) et onglet caché ; image fixe si `prefers-reduced-motion`.
import { onBeforeUnmount, watch } from 'vue'
import type { Ref } from 'vue'
import { FILS_HERO, hexVersRgb } from '~/utils/explorer-hero'

type Rgb = [number, number, number]
/** Les trois couleurs de fils (terracotta, bordeaux, ocre), toujours présentes toutes les trois. */
type CouleursFils = [Rgb, Rgb, Rgb]

const TRACE_RECUL_DEFAUT: CouleursFils = [[180, 83, 47], [138, 47, 69], [148, 100, 9]]
const FACTEUR_ECART_BUREAU = 0.62
const FACTEUR_ECART_MOBILE = 0.8
/** Position du point de rencontre (part de la largeur et de la hauteur du canvas) : à droite du titre au bureau. */
const FOYER = { bureauX: 0.8, bureauY: 0.56, mobileX: 0.7, mobileY: 0.5 } as const
const EPAISSEUR_FIL = 1
const RAYON_POINT = 4.5
const RAYON_ONDE_BASE = 6
const RAYON_ONDE_AMPLITUDE = 26
const TEMPS_DEPART = 4

export function useFilsHero(canvas: Ref<HTMLCanvasElement | null>, onPret: () => void): void {
  let ctx: CanvasRenderingContext2D | null = null
  let largeur = 0
  let hauteur = 0
  let raf = 0
  let t = TEMPS_DEPART
  let dernier = 0
  let visible = true
  let mobile = false
  let couleurs: CouleursFils = TRACE_RECUL_DEFAUT
  let opacite: number = FILS_HERO.opaciteDefaut
  let demarre = false
  const nettoyages: Array<() => void> = []

  const reduit = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

  function lireCouleurs(): void {
    const style = getComputedStyle(document.documentElement)
    const [premiere, deuxieme, troisieme] = FILS_HERO.couleurs.map((nom) => hexVersRgb(style.getPropertyValue(nom)))
    if (premiere && deuxieme && troisieme) couleurs = [premiere, deuxieme, troisieme]
    opacite = Number.parseFloat(style.getPropertyValue(FILS_HERO.opacite)) || FILS_HERO.opaciteDefaut
  }

  function mesurer(): void {
    const cv = canvas.value
    if (!cv || !ctx) return
    const densite = Math.min(window.devicePixelRatio || 1, FILS_HERO.densiteMax)
    largeur = cv.clientWidth
    hauteur = cv.clientHeight
    mobile = largeur < FILS_HERO.largeurMobile
    cv.width = Math.round(largeur * densite)
    cv.height = Math.round(hauteur * densite)
    ctx.setTransform(densite, 0, 0, densite, 0, 0)
  }

  function dessiner(): void {
    const cv = canvas.value
    if (!ctx || !cv || !largeur || !hauteur) return
    ctx.clearRect(0, 0, largeur, hauteur)
    const n = mobile ? FILS_HERO.nombreMobile : FILS_HERO.nombre
    const cy = hauteur * (mobile ? FOYER.mobileY : FOYER.bureauY)
    const ecart = hauteur * (mobile ? FACTEUR_ECART_MOBILE : FACTEUR_ECART_BUREAU)
    const kx = largeur * (mobile ? FOYER.mobileX : FOYER.bureauX) + Math.sin(t * 0.11) * largeur * (mobile ? 0.04 : 0.03)
    const ky = cy + Math.sin(t * 0.17) * hauteur * (mobile ? 0.04 : 0.05)
    const zone = largeur * (mobile ? 0.2 : 0.14)
    const [a, b, c] = couleurs
    const degrade = ctx.createLinearGradient(0, 0, largeur, 0)
    degrade.addColorStop(0, `rgba(${a.join(',')},0)`)
    degrade.addColorStop(mobile ? 0.12 : 0.5, `rgba(${a.join(',')},${opacite * 0.5})`)
    degrade.addColorStop(0.72, `rgba(${b.join(',')},${opacite})`)
    degrade.addColorStop(1, `rgba(${c.join(',')},${opacite * 0.85})`)
    ctx.strokeStyle = degrade
    ctx.lineWidth = EPAISSEUR_FIL
    const pas = Math.max(6, largeur / 170)
    for (let i = 0; i < n; i += 1) {
      const p = i / (n - 1) - 0.5
      ctx.beginPath()
      for (let x = -pas; x <= largeur + pas; x += pas) {
        const dx = (x - kx) / zone
        const serre = Math.exp(-dx * dx)
        const apres = x > kx ? 0.5 : 1
        const ondule = Math.sin(x * 0.006 + t * 0.5 + p * 2.4) * hauteur * 0.035 + Math.sin(x * 0.0023 - t * 0.32 + p * 1.3) * hauteur * 0.05
        const y = ky + (cy - ky) * (1 - serre) + p * ecart * apres * (1 - serre * 0.97) + ondule * (1 - serre * 0.85)
        if (x === -pas) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
    const onde = (t * 0.35) % 1
    ctx.fillStyle = `rgb(${a.join(',')})`
    ctx.beginPath()
    ctx.arc(kx, ky, RAYON_POINT, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = `rgba(${a.join(',')},${((1 - onde) * 0.6).toFixed(3)})`
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(kx, ky, RAYON_ONDE_BASE + onde * RAYON_ONDE_AMPLITUDE, 0, Math.PI * 2)
    ctx.stroke()
  }

  function boucle(maintenant: number): void {
    raf = requestAnimationFrame(boucle)
    const dt = Math.min(maintenant - (dernier || maintenant), FILS_HERO.pasMaxMs)
    dernier = maintenant
    t += dt * FILS_HERO.vitesse
    dessiner()
  }

  function arreter(): void {
    cancelAnimationFrame(raf)
    raf = 0
  }

  function majAnimation(): void {
    if (visible && !document.hidden && !reduit()) {
      if (!raf) {
        dernier = 0
        raf = requestAnimationFrame(boucle)
      }
    } else arreter()
  }

  function demarrer(): void {
    if (demarre) return
    const cv = canvas.value
    ctx = cv?.getContext('2d') ?? null
    if (!cv || !ctx) return
    demarre = true
    mesurer()
    lireCouleurs()
    dessiner()
    onPret()

    const redim = new ResizeObserver(() => {
      mesurer()
      dessiner()
    })
    redim.observe(cv)
    const vue = new IntersectionObserver((entrees) => {
      visible = entrees.some((entree) => entree.isIntersecting)
      majAnimation()
    })
    vue.observe(cv)
    const mouvement = window.matchMedia('(prefers-reduced-motion: reduce)')
    const surMouvement = (): void => {
      majAnimation()
      dessiner()
    }
    document.addEventListener('visibilitychange', majAnimation)
    mouvement.addEventListener('change', surMouvement)
    nettoyages.push(
      () => redim.disconnect(),
      () => vue.disconnect(),
      () => document.removeEventListener('visibilitychange', majAnimation),
      () => mouvement.removeEventListener('change', surMouvement),
    )
    majAnimation()
  }

  // Le canvas n'existe qu'après le montage du composant (client seulement) : on s'attache à son apparition.
  watch(canvas, (element) => {
    if (element) demarrer()
  }, { flush: 'post' })

  onBeforeUnmount(() => {
    arreter()
    for (const nettoyer of nettoyages) nettoyer()
    nettoyages.length = 0
    demarre = false
  })
}
