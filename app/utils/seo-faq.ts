// Données structurées FAQPage de la page d'accueil. Fonction pure, sans Vue.
// Le JSON-LD est construit depuis le MÊME tableau que la FAQ affichée (`FAQ` de `~/data/landing`, lu par `Faq.vue`) :
// il ne peut pas dire autre chose que la page. Texte brut, identique au texte visible, sans balises.
//
// Valeur de citation non démontrée : Google a restreint l'affichage des extraits FAQ dans ses résultats, et aucune mesure
// n'établit que ce balisage améliore la citation par les moteurs à IA. Il est émis parce qu'il est exact et peu coûteux,
// sans promesse de gain de visibilité.

export interface QuestionReponseSource {
  question: string
  reponse: string
}

export interface SchemaQuestion {
  '@type': 'Question'
  name: string
  acceptedAnswer: { '@type': 'Answer', text: string }
}

export interface SchemaFaqPage {
  '@type': 'FAQPage'
  mainEntity: SchemaQuestion[]
}

/** Espaces de bord retirés, espaces internes réduits : la valeur que voit le lecteur, sans mise en forme. */
function texteBrut(valeur: string): string {
  return valeur.replace(/\s+/g, ' ').trim()
}

/** FAQPage des questions données (dans l'ordre affiché). Les entrées sans question ou sans réponse sont ignorées ; aucune FAQ vide n'est émise. */
export function construireFaqPage(questions: readonly QuestionReponseSource[]): SchemaFaqPage | null {
  const mainEntity = questions
    .map(({ question, reponse }) => ({ question: texteBrut(question), reponse: texteBrut(reponse) }))
    .filter(({ question, reponse }) => question !== '' && reponse !== '')
    .map(({ question, reponse }): SchemaQuestion => ({
      '@type': 'Question',
      name: question,
      acceptedAnswer: { '@type': 'Answer', text: reponse },
    }))
  return mainEntity.length > 0 ? { '@type': 'FAQPage', mainEntity } : null
}
