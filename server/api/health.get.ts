import { codeHttpSante, reponsePubliqueSante, verifierSante } from '../services/health'

// Réponse publique minimale : le code HTTP (200 / 503) porte l'information utile aux contrôles de déploiement et à
// nginx ; le corps ne livre ni la version de l'application ni l'état détaillé de la base et de Redis.
export default defineEventHandler(async (event) => {
  const etat = await verifierSante()
  setResponseStatus(event, codeHttpSante(etat))
  return reponsePubliqueSante(etat)
})
