import { readFileSync } from 'node:fs';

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

/**
 * A message of the compiler for a French program (v1.9): the sentence in French (src/french-messages.txt),
 * then the words of Paragraph between quotes in French ("do" → "faire").
 */
export function frenchMessage(message) {
  const sentence = translate(message, 0) ?? message;
  return sentence.replace(/"([^"\s]+)"/g, (whole, word) => (FRENCH_OF[word] ? `"${FRENCH_OF[word]}"` : whole));
}

/** The messages of src/french-messages.txt: { english: [literal, literal…], placeholders: [1, 2…], french }. */
const MESSAGES = readMessages(readFileSync(new URL('./french-messages.txt', import.meta.url), 'utf8'));

function readMessages(text) {
  const messages = [];
  let english = null;
  for (const line of text.split('\n')) {
    if (line.startsWith('en ')) english = line.slice(3);
    else if (line.startsWith('fr ') && english !== null) {
      messages.push({ ...pieces(english), french: line.slice(3) });
      english = null;
    }
  }
  return messages;
}

/** "a $1 b $2" → literals ["a ", " b ", ""] and placeholders [1, 2] ("$" before a digit starts a placeholder). */
function pieces(english) {
  const literals = [];
  const placeholders = [];
  let literal = '';
  for (let i = 0; i < english.length; i++) {
    if (english[i] === '$' && i + 1 < english.length && english[i + 1] >= '0' && english[i + 1] <= '9') {
      literals.push(literal);
      placeholders.push(Number(english[i + 1]));
      literal = '';
      i++;
    } else literal += english[i];
  }
  literals.push(literal);
  return { literals, placeholders, score: literals.join('').length };
}

/** The parts of a message that take the place of $1, $2… (null when the message has another shape). */
function match(m, message) {
  const { literals } = m;
  if (!message.startsWith(literals[0])) return null;
  if (literals.length === 1) return message === literals[0] ? [] : null;
  const parts = [];
  let at = literals[0].length;
  for (let k = 1; k < literals.length; k++) {
    const literal = literals[k];
    let part;
    if (k === literals.length - 1) {
      if (message.length - literal.length < at || !message.endsWith(literal)) return null;
      part = message.slice(at, message.length - literal.length);
    } else {
      const found = message.indexOf(literal, at);
      if (found < 0) return null;
      part = message.slice(at, found);
      at = found + literal.length;
    }
    // a part between quotes ("$1") is a name: it has no quote inside
    if (literals[k - 1].endsWith('"') && literal.startsWith('"') && part.includes('"')) return null;
    parts.push(part);
  }
  return parts;
}

/** The message in French, or null when no message of the file has its shape (the longest one wins). */
function translate(message, depth) {
  let best = null;
  let parts = null;
  for (const m of MESSAGES) {
    if (best && m.score <= best.score) continue;
    const found = match(m, message);
    if (found) {
      best = m;
      parts = found;
    }
  }
  if (!best) return null;
  let out = '';
  const french = best.french;
  for (let i = 0; i < french.length; i++) {
    if (french[i] === '$' && i + 1 < french.length && french[i + 1] >= '0' && french[i + 1] <= '9') {
      const k = best.placeholders.indexOf(Number(french[i + 1]));
      out += k < 0 ? '' : translatePart(parts[k], depth);
      i++;
    } else out += french[i];
  }
  return out;
}

/** A part of a message: one of the messages of the file, a type or words of Paragraph, else as it is. */
function translatePart(part, depth) {
  if (part === '') return part;
  if (depth < 3) {
    const sentence = translate(part, depth + 1);
    if (sentence !== null) return sentence;
  }
  return frenchWords(part) ?? part;
}

/** The words of a type, in French ("an array of int" → "un tableau de entier"). */
const TYPE_WORDS = {
  address: 'adresse', action: 'action', number: 'nombre', anything: "n'importe quoi", nothing: 'rien',
  tinyint: 'tinyint', smallint: 'smallint', bigint: 'bigint', exact: 'exact',
};
const FEMININE = new Set(['lettre', 'Liste', 'Heure', 'DateHeure', 'Durée', 'Date', 'action', 'adresse', 'fonction']);

/** "an int or nothing" → "un entier ou rien"; null when a word is not a word of Paragraph (a name…). */
function frenchWords(text) {
  const words = text.split(' ');
  const out = [];
  let known = false;
  for (const w of words) {
    const open = w.startsWith('(') ? '(' : '';
    let core = w.slice(open.length);
    const close = core.endsWith(')') ? ')' : core.endsWith(',') ? ',' : '';
    core = core.slice(0, core.length - close.length);
    if (core === 'a' || core === 'an') {
      out.push({ open, word: null, close });
      known = true;
    } else if (Object.hasOwn(TYPE_WORDS, core)) {
      out.push({ open, word: TYPE_WORDS[core], close });
      known = true;
    } else if (Object.hasOwn(FRENCH_OF, core)) {
      out.push({ open, word: FRENCH_OF[core], close });
      known = true;
    } else if (/^[A-Z][A-Za-z0-9_]*$/.test(core)) {
      out.push({ open, word: core, close });
    } else return null;
  }
  if (!known) return null;
  return out.map((w, i) => {
    const word = w.word ?? (i + 1 < out.length && FEMININE.has(out[i + 1].word) ? 'une' : 'un');
    return w.open + word + w.close;
  }).join(' ');
}

/** The French sentence of an English message of the compiler, or null when src/french-messages.txt does not have it. */
export function frenchSentence(message) {
  return translate(message, 0);
}
