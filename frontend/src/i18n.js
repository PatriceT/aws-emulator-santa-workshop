import { createContext, useContext } from 'react'
import JOUETS_EN from './jouets-en.json'
import VILLES_EN from './villes-en.json'

// Textes de l'interface, en français et en anglais. Les valeurs entre accolades sont remplacées.
const TEXTES = {
  fr: {
    marque: 'L’atelier du Père Noël',
    navEcrire: 'Écrire au Père Noël', navAtelier: 'Entrer dans l’atelier', langue: 'English', langueCode: 'EN',
    pied: 'Application fictive de démonstration, qui tourne sur AWS Emulator : API Gateway, Lambda, SQS, Step Functions, DynamoDB, S3, Comprehend, Amazon Location, EventBridge, SES, Cognito et CloudWatch.',
    // lettre
    salut: 'Cher Père Noël,', jeMappelle: 'Je m’appelle', jai: 'j’ai', ans: 'ans', jHabite: 'et j’habite à',
    taLettre: 'Ta lettre', placeholder: 'Cette année, j’ai été très sage… Pour Noël, je voudrais…',
    joindre: 'Joindre un dessin', auHasard: 'Prendre une lettre au hasard', poster: 'Poster la lettre', autre: 'Écrire une autre lettre',
    tonDessin: 'Ton dessin', dessinLourd: 'Ce dessin pèse plus de 1,5 Mo. Choisis une image plus légère.',
    erreur400: 'Il manque ton prénom, ta ville ou ta lettre.', timbre: 'Pôle Nord',
    trajet: 'Le trajet de ta lettre', trajetVide: 'Poste ta lettre : tu verras ici chaque étape, de la boîte aux lettres jusqu’au traîneau.',
    numero: 'Lettre n° {id}', dejaRecue: '. Le Père Noël l’avait déjà reçue : elle n’est pas traitée deux fois.',
    illisibleSuivi: 'Les lutins n’arrivent pas à lire cette lettre. Elle attend dans la boîte des lettres illisibles.',
    sansVoeuSuivi: 'Pas de jouet demandé : le Père Noël a bien noté ton vœu.',
    plusEnStock: '{jouet} : plus en stock', aLaPlace: 'à la place de : {jouet}', depuis: '{km} km depuis Rovaniemi',
    // étapes et pièces
    recue: 'Courrier reçu', lue: 'Lecture', fabrication: 'À l’établi', emballee: 'Emballage', traineau: 'Dans le traîneau',
    illisible: 'Illisible', sans_voeu: 'Sans jouet',
    pieceRecue: 'Bureau de poste', pieceLue: 'Salle de lecture', pieceFabrication: 'L’établi', pieceEmballee: 'Emballage', pieceTraineau: 'Garage du traîneau',
    // connexion
    entreeLutins: 'Entrée des lutins', entreeTexte: 'L’atelier est réservé au personnel. Le mot de passe du lutin de démonstration est dans le README.',
    email: 'E-mail', motDePasse: 'Mot de passe', entrer: 'Entrer dans l’atelier', mauvaisMdp: 'E-mail ou mot de passe incorrect.',
    // atelier
    registre1: 'lettres reçues,', registre2: 'en cours à l’atelier,', registre3: 'dans le traîneau.',
    posterDemo: 'Poster les 100 lettres de démo', postees: 'Lettres postées : {fait} sur {total}', sortir: 'Sortir',
    bilanDemo: '{n} nouvelles lettres postées, {d} doublons écartés', bilanErreurs: ', {e} refusées par l’API',
    renvoyees: 'Les lettres illisibles sont renvoyées au tri.', renvoiImpossible: 'Renvoi impossible : {msg}',
    aide: 'Clique sur une pièce pour ouvrir ses lettres sur le côté, sur la caisse « ? » pour les lettres illisibles, ou sur les étagères de l’établi pour la réserve de jouets.',
    aucune: 'Aucune lettre ici pour le moment.', sansJouet: 'Lettres sans jouet demandé : ',
    illisibles: 'Lettres illisibles', illisiblesTexte: 'Après deux essais de tri, ces lettres attendent dans la file des lettres illisibles.',
    renvoyer: 'Les renvoyer au tri', reserve: 'Réserve de jouets', rupture: 'rupture', surStock: '{q} sur {i}',
    ruptures: '{n} RUPTURE', rupturesN: '{n} RUPTURES', etPlus: 'et {n} de plus',
    // étiquettes et fiche
    lettreDe: 'Lettre de {prenom}, {age} ans, {ville}', ageVille: '{age} ans, {ville}', lettreEn: 'lettre en {lg}',
    tonPOSITIVE: 'ton joyeux', tonNEGATIVE: 'ton triste', tonNEUTRAL: 'ton neutre', tonMIXED: 'ton mitigé', tonInconnu: 'ton inconnu',
    avecDessin: 'avec un dessin', remplacement: '(remplacement)', ruptureDe: '{jouet} : rupture', fermer: 'Fermer',
    ouEnEst: 'Où en est-elle', lecture: 'Lecture', lectureVal: 'langue {lg}, {ton}', phrases: 'Phrases clés', cadeaux: 'Cadeaux',
    tournee: 'Tournée', tourneeVal: '{km} km, {h} h de route ({src})', etapes: 'Étapes', etapeA: '{etape} à {t}',
    'index de lieux': 'index de lieux', 'table locale': 'table locale', dessinDe: 'Dessin de {prenom}',
    scene: 'La maison des lutins, vue en coupe', pieceAria: '{titre} : {n} lettre(s)',
    // nouveautés : coulisses, direct, pause, réserve, carte, départ du traîneau
    coulisses: 'Coulisses', coulissesOn: 'Masquer les coulisses', direct: 'en direct', actualisation: 'actualisé toutes les 5 s',
    dernierPassage: 'dernier passage il y a {s} s', aucunPassage: 'aucun passage récent',
    cFileSqs: 'File SQS : {v} en attente, {c} en cours', cDlq: 'File des illisibles : {n}',
    cSfnCours: 'Exécutions en cours : {n}', cSfnOk: 'Exécutions réussies : {n}', cLutins: 'Lutins lecteurs : {etat}',
    cLutinsT: 'Lutin du traîneau : {etat}', auTravail: 'au travail', enPause: 'en pause', cRuptures: 'Jouets en rupture : {n}',
    cCw: 'CloudWatch, 5 min : {n} transitions', cSes: 'E-mails SES (24 h) : {n}', cJournal: 'Journal SQS : {n} messages',
    cWs: 'Navigateurs en direct : {n}', cErreur: '{n} appel(s) en échec',
    pauseLecteurs: 'Mettre les lutins lecteurs en pause', reveilLecteurs: 'Réveiller les lutins lecteurs',
    pauseTraineau: 'Mettre le lutin du traîneau en pause', reveilTraineau: 'Réveiller le lutin du traîneau',
    pauseExplication: 'Panne volontaire : les lettres s’accumulent à l’étape d’avant, puis repartent au réveil. Step Functions les attend jusqu’à 15 minutes.',
    reappro: 'Réapprovisionner la réserve', reapproFait: 'Réserve réapprovisionnée : {n} jouets remis en stock.',
    voirCarte: 'Voir la carte de la tournée', carteTitre: 'La tournée du traîneau',
    carteExplication: 'Une courbe par ville livrée, depuis Rovaniemi. Les distances « par la route » viennent d’Amazon Location dans l’émulateur : elles valent en moyenne {ratio} fois la distance à vol d’oiseau, ce qui ressemble à un calcul synthétique plutôt qu’à un vrai itinéraire. L’émulateur trouve d’ailleurs une « route » jusqu’à Sydney, Papeete ou Reykjavik.',
    carteVide: 'Aucune lettre n’est encore dans le traîneau.', carteVille: 'Ville', carteLettres: 'Lettres', carteRoute: 'Route (km)',
    carteVol: 'Vol d’oiseau (km)', carteRatio: 'Rapport', virgule: ',', carteCredit: 'Fond de carte : Natural Earth (domaine public), projection Equal Earth.',
    departs: 'Départs du traîneau : {n}',
    vueMaison: 'La maison', vueTournee: 'La tournée', lettresDe: 'Lettres de {ville}',
    reponseTitre: 'La réponse du Père Noël', reponseAudio: 'Écouter le Père Noël',
    reponseSecours: 'Réponse écrite à partir d’un modèle de lettre : AWS Emulator ne fait tourner aucun modèle de langue, Amazon Bedrock y renvoie un texte de remplacement.',
    reponseMuette: 'Dans l’émulateur, Amazon Polly renvoie un MP3 de la bonne durée, mais muet.',
    carteResume: '{v} villes, {l} lettres dans le traîneau, {km} km de « route » au total.',
    carteChoisir: 'Survole ou clique une ville pour voir ses lettres.',
    legende: 'Légende', legDepart: 'Rovaniemi, départ du traîneau', legTaille: 'Nombre de lettres par ville',
    legTrajet: 'Trajet du traîneau', legChoix: 'Ville choisie',
    zMonde: 'Monde', zEurope: 'Europe', zAfrique: 'Afrique', zAmeriques: 'Amériques', zAsie: 'Asie et Océanie',
    ficheLettres: '{n} lettre(s)', fichePrenoms: 'Enfants', ficheCadeaux: 'Cadeaux les plus demandés', ficheLangues: 'Langues',
    ficheRoute: '« Route » émulée', ficheVol: 'À vol d’oiseau', ficheRatio: 'Rapport', ficheDuree: 'Durée annoncée',
    voirLettres: 'Voir les lettres de {ville}', voirTableau: 'Comparer les distances de toutes les villes',
  },
  en: {
    marque: 'Santa’s Workshop',
    navEcrire: 'Write to Santa', navAtelier: 'Enter the workshop', langue: 'Français', langueCode: 'FR',
    pied: 'Fictional demo app running on AWS Emulator: API Gateway, Lambda, SQS, Step Functions, DynamoDB, S3, Comprehend, Amazon Location, EventBridge, SES, Cognito and CloudWatch.',
    salut: 'Dear Santa,', jeMappelle: 'My name is', jai: 'I am', ans: 'years old', jHabite: 'and I live in',
    taLettre: 'Your letter', placeholder: 'This year I have been very good… For Christmas, I would like…',
    joindre: 'Attach a drawing', auHasard: 'Pick a random letter', poster: 'Post the letter', autre: 'Write another letter',
    tonDessin: 'Your drawing', dessinLourd: 'This drawing is larger than 1.5 MB. Choose a smaller picture.',
    erreur400: 'Your name, your town or your letter is missing.', timbre: 'North Pole',
    trajet: 'Your letter’s journey', trajetVide: 'Post your letter: you will see each step here, from the postbox to the sleigh.',
    numero: 'Letter no. {id}', dejaRecue: '. Santa already has this letter: it is not handled twice.',
    illisibleSuivi: 'The elves cannot read this letter. It is waiting in the unreadable letters box.',
    sansVoeuSuivi: 'No toy asked for: Santa has noted your wish.',
    plusEnStock: '{jouet}: out of stock', aLaPlace: 'instead of: {jouet}', depuis: '{km} km from Rovaniemi',
    recue: 'Mail received', lue: 'Reading', fabrication: 'At the workbench', emballee: 'Wrapping', traineau: 'In the sleigh',
    illisible: 'Unreadable', sans_voeu: 'No toy',
    pieceRecue: 'Post office', pieceLue: 'Reading room', pieceFabrication: 'Workbench', pieceEmballee: 'Wrapping room', pieceTraineau: 'Sleigh garage',
    entreeLutins: 'Elves only', entreeTexte: 'The workshop is for staff only. The demo elf’s password is in the README.',
    email: 'Email', motDePasse: 'Password', entrer: 'Enter the workshop', mauvaisMdp: 'Wrong email or password.',
    registre1: 'letters received,', registre2: 'in progress in the workshop,', registre3: 'in the sleigh.',
    posterDemo: 'Post the 100 demo letters', postees: 'Letters posted: {fait} of {total}', sortir: 'Log out',
    bilanDemo: '{n} new letters posted, {d} duplicates set aside', bilanErreurs: ', {e} refused by the API',
    renvoyees: 'The unreadable letters are sent back to sorting.', renvoiImpossible: 'Could not send them back: {msg}',
    aide: 'Click a room to open its letters at the side, the “?” crate for unreadable letters, or the workbench shelves for the toy stock.',
    aucune: 'No letters here right now.', sansJouet: 'Letters with no toy wish: ',
    illisibles: 'Unreadable letters', illisiblesTexte: 'After two sorting attempts, these letters wait in the unreadable letters queue.',
    renvoyer: 'Send them back to sorting', reserve: 'Toy stock', rupture: 'out of stock', surStock: '{q} of {i}',
    ruptures: '{n} OUT OF STOCK', rupturesN: '{n} OUT OF STOCK', etPlus: 'and {n} more',
    lettreDe: 'Letter from {prenom}, {age}, {ville}', ageVille: '{age}, {ville}', lettreEn: 'letter in {lg}',
    tonPOSITIVE: 'happy tone', tonNEGATIVE: 'sad tone', tonNEUTRAL: 'neutral tone', tonMIXED: 'mixed tone', tonInconnu: 'tone unknown',
    avecDessin: 'with a drawing', remplacement: '(substitute)', ruptureDe: '{jouet}: out of stock', fermer: 'Close',
    ouEnEst: 'Where it is', lecture: 'Reading', lectureVal: 'language {lg}, {ton}', phrases: 'Key phrases', cadeaux: 'Gifts',
    tournee: 'Route', tourneeVal: '{km} km, {h} h on the road ({src})', etapes: 'Steps', etapeA: '{etape} at {t}',
    'index de lieux': 'place index', 'table locale': 'local table', dessinDe: 'Drawing by {prenom}',
    scene: 'The elves’ house, cut away', pieceAria: '{titre}: {n} letter(s)',
    coulisses: 'Behind the scenes', coulissesOn: 'Hide behind the scenes', direct: 'live', actualisation: 'refreshed every 5 s',
    dernierPassage: 'last letter {s} s ago', aucunPassage: 'no recent letter',
    cFileSqs: 'SQS queue: {v} waiting, {c} in flight', cDlq: 'Unreadable queue: {n}',
    cSfnCours: 'Executions running: {n}', cSfnOk: 'Executions succeeded: {n}', cLutins: 'Reading elves: {etat}',
    cLutinsT: 'Sleigh elf: {etat}', auTravail: 'working', enPause: 'paused', cRuptures: 'Toys out of stock: {n}',
    cCw: 'CloudWatch, 5 min: {n} transitions', cSes: 'SES emails (24 h): {n}', cJournal: 'SQS log: {n} messages',
    cWs: 'Live browsers: {n}', cErreur: '{n} call(s) failed',
    pauseLecteurs: 'Pause the reading elves', reveilLecteurs: 'Wake the reading elves',
    pauseTraineau: 'Pause the sleigh elf', reveilTraineau: 'Wake the sleigh elf',
    pauseExplication: 'Planned outage: letters pile up at the previous step, then move on when the elves wake up. Step Functions waits for them for up to 15 minutes.',
    reappro: 'Restock the toys', reapproFait: 'Stock refilled: {n} toys back on the shelves.',
    voirCarte: 'See the sleigh route map', carteTitre: 'The sleigh’s route',
    carteExplication: 'One curve per town delivered, from Rovaniemi. The “by road” distances come from Amazon Location in the emulator: on average they are {ratio} times the straight-line distance, which looks like a synthetic calculation rather than a real route. The emulator even finds a “road” to Sydney, Papeete or Reykjavik.',
    carteVide: 'No letter is in the sleigh yet.', carteVille: 'Town', carteLettres: 'Letters', carteRoute: 'Road (km)',
    carteVol: 'Straight line (km)', carteRatio: 'Ratio', virgule: '.', carteCredit: 'Base map: Natural Earth (public domain), Equal Earth projection.',
    departs: 'Sleigh departures: {n}',
    vueMaison: 'The house', vueTournee: 'The route', lettresDe: 'Letters from {ville}',
    reponseTitre: 'Santa’s reply', reponseAudio: 'Listen to Santa',
    reponseSecours: 'Reply written from a letter template: AWS Emulator runs no language model, so Amazon Bedrock returns placeholder text.',
    reponseMuette: 'In the emulator, Amazon Polly returns an MP3 of the right length, but silent.',
    carteResume: '{v} towns, {l} letters in the sleigh, {km} km of “road” in total.',
    carteChoisir: 'Hover or click a town to see its letters.',
    legende: 'Key', legDepart: 'Rovaniemi, where the sleigh leaves', legTaille: 'Letters per town',
    legTrajet: 'Sleigh route', legChoix: 'Selected town',
    zMonde: 'World', zEurope: 'Europe', zAfrique: 'Africa', zAmeriques: 'Americas', zAsie: 'Asia and Oceania',
    ficheLettres: '{n} letter(s)', fichePrenoms: 'Children', ficheCadeaux: 'Most wanted gifts', ficheLangues: 'Languages',
    ficheRoute: 'Emulated “road”', ficheVol: 'Straight line', ficheRatio: 'Ratio', ficheDuree: 'Stated duration',
    voirLettres: 'See the letters from {ville}', voirTableau: 'Compare distances for every town',
  },
}

export const LangueContexte = createContext({ lg: 'fr', t: (k) => k, jouet: (n) => n })

export function outils(lg) {
  const dico = TEXTES[lg] || TEXTES.fr
  const t = (cle, vars = {}) => String(dico[cle] ?? TEXTES.fr[cle] ?? cle).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '')
  const jouet = (nom) => (lg === 'en' && nom ? JOUETS_EN[nom] || nom : nom)
  const ville = (nom) => (lg === 'en' && nom ? VILLES_EN[nom] || nom : nom)
  const nombre = (n) => Number(n).toLocaleString(lg === 'en' ? 'en-GB' : 'fr-FR')
  return { lg, t, jouet, ville, nombre }
}

export const useLangue = () => useContext(LangueContexte)

export function langueInitiale() {
  try {
    const l = localStorage.getItem('langue')
    if (l === 'fr' || l === 'en') return l
  } catch { /* stockage indisponible */ }
  return (navigator.language || 'fr').toLowerCase().startsWith('fr') ? 'fr' : 'en'
}
