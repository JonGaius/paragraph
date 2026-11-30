// Paragraph in French (v1.3): "bof language = "fr" end" at the top of a file, then the program is written
// with French words. The lexer turns each French word into the English word it stands for, so the rest of
// the compiler does not change. The English words keep working too.
//
//   bof language = "fr" fin                     bof language = "fr" end
//   âge = 17                                    âge = 17
//   si âge < 18 : montre "mineur"        →      if âge < 18 : show "mineur"
//   sinon : montre "majeur"                     else : show "majeur"

/** French word → English word. */
export const FRENCH = {
  // the core
  montre: 'show', est: 'is', toujours: 'always', vrai: 'true', faux: 'false',
  si: 'if', mais: 'but', sinon: 'else', faire: 'do', fin: 'end', et: 'and', ou: 'or', non: 'not',
  'répète': 'repeat', fois: 'times', tant_que: 'while', 'jusqu_à': 'until', pour_chaque: 'for_each',
  dans: 'in', 'à': 'to', pas: 'step', 'arrête_ici': 'end_here', passe: 'skip', selon: 'depending_on', autrement: 'otherwise',
  'définis': 'define', avec: 'with', 'à_faire': 'to_do', rends: 'return', fais: 'do_it',
  ajoute: 'add', retire: 'remove', tous: 'all', depuis: 'from', remplace: 'replace', efface: 'clear', coupe: 'cut',
  tronque: 'truncate', trie: 'sort', 'décroissant': 'descending', inverse: 'reverse', mets: 'put', prends: 'pick',
  de: 'of', en: 'at', par: 'by', 'où': 'where', il: 'it', contient: 'contains', vide: 'empty', joins: 'join', 'sépare': 'split',
  oups: 'oops', 'vérifie': 'check', essaie: 'try_it', si_erreur: 'if_wrong', si_ok: 'if_good', 'quand_même': 'anyway',
  'réessaie': 'retry', ceci: 'this', classe: 'class', objet: 'object', choix: 'choice', 'capacité': 'ability',
  fin_classe: 'close_class', fin_objet: 'close_object', fin_choix: 'close_choice', 'fin_capacité': 'close_ability',
  entre: 'between', nouveau: 'new', nouvelle: 'new', a: 'has', mon: 'my', ma: 'my', mes: 'my',
  'privé': 'private', lecture_seule: 'readonly', peut: 'can', comme: 'as',
  arrondis: 'round', 'mélange': 'shuffle', attends: 'wait', 'échange': 'swap', demande: 'ask', convertis: 'convert',
  commence_par: 'starts_with', finit_par: 'ends_with', 'ressemble_à': 'matches',
  autorise: 'authorize', interdis: 'unauthorize', lis: 'read', 'récupère': 'get', utilise: 'use', lance: 'launch',
  quitte: 'quit', existe: 'exists', quand: 'when', tous_les: 'every', reprends: 'resume', 'arrête': 'stop',
  sans_protection: 'unsafe', rien: 'nothing', 'sûr': 'safe', 'délie': 'unlink', verrouille: 'lock',
  'déverrouille': 'unlock', chaque: 'each', 'en_arrière_plan': 'in_background',
  // types
  entier: 'int', 'décimal': 'decimal', 'booléen': 'bool', texte: 'text', lettre: 'letter', tableau: 'array', dico: 'map',
  flottant: 'float', 'non_signé': 'unsigned',
  Liste: 'List', Ensemble: 'Set', Heure: 'Time', DateHeure: 'DateTime', 'Durée': 'Duration', Fichier: 'File', Dossier: 'Folder',
  // words that are not reserved
  change: 'changes', 'être': 'be', 'lié': 'linked', avant: 'before', 'après': 'after', 'derrière': 'behind', devant: 'ahead',
  devient: 'becomes', une: 'a', un: 'a', chiffre: 'digit', donne: 'gives', extrais: 'take', fini: 'done', pour: 'for', 'n_importe_quoi': 'anything', grille: 'table', gras: 'bold', hexa: 'hex', binaire: 'binary',
  fichiers: 'files', dossiers: 'folders', dossier: 'folder', sous: 'under', au_dessus: 'above',
  premier: 'first', dernier: 'last', taille: 'size', somme: 'sum', moyenne: 'average', haut: 'top', bas: 'bottom',
  'trié': 'sorted', 'inversé': 'reversed', copie: 'copy', 'clés': 'keys', valeurs: 'values', nombre: 'count',
  arrondi: 'rounded', plancher: 'floor', plafond: 'ceil', racine: 'root', majuscules: 'upper', minuscules: 'lower',
  capitalise: 'capitalize', nettoie: 'trim', produit: 'product', pgcd: 'gcd', borne: 'clamp', hasard: 'random', suivant: 'next', 'précédent': 'previous', nom: 'name', chemin: 'path',
  // units and colors
  milliseconde: 'millisecond', millisecondes: 'milliseconds', seconde: 'second', secondes: 'seconds',
  heure: 'hour', heures: 'hours', jour: 'day', jours: 'days', semaine: 'week', semaines: 'weeks',
  an: 'year', ans: 'years', 'année': 'year', 'années': 'years',
  rouge: 'red', vert: 'green', jaune: 'yellow', bleu: 'blue', blanc: 'white', gris: 'gray',
};

/** English word → the French word shown in error messages. */
export const FRENCH_OF = Object.fromEntries(
  Object.entries(FRENCH).filter(([fr]) => !['nouvelle', 'ma', 'mes', 'année', 'années'].includes(fr)).map(([fr, en]) => [en, fr]),
);

/**
 * The language of a file: "fr" if its header says so (bof … language = "fr" … end/fin), otherwise "en".
 * @param {string} source
 */
export function languageOf(source) {
  const header = /^\s*(?:#[^#]*#\s*)*bof\b([\s\S]*?)\b(?:end|fin)\b/.exec(source);
  if (!header) return 'en';
  const setting = /\b(?:language|langue)\s*=\s*"(\w+)"/.exec(header[1]);
  return setting && setting[1] === 'fr' ? 'fr' : 'en';
}

/** An error message for a French program: the words of Paragraph between quotes are given in French. */
export function frenchMessage(message) {
  return message.replace(/"([^"\s]+)"/g, (whole, word) => (FRENCH_OF[word] ? `"${FRENCH_OF[word]}"` : whole));
}
