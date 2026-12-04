// A program written in French gets its messages in French (v1.9): src/french-messages.txt, read by
// src/french.js (and by the compiler written in Paragraph, bootstrap/french.parag).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import { frenchMessage, frenchSentence } from '../src/french.js';
import { compile, ParagraphError } from '../src/index.js';

const root = join(import.meta.dirname, '..');

test('french-messages.txt: each English message has a French one, with the same $1, $2…', () => {
  const lines = readFileSync(join(root, 'src', 'french-messages.txt'), 'utf8').split('\n').filter((l) => l.startsWith('en ') || l.startsWith('fr '));
  assert.equal(lines.length % 2, 0);
  const seen = new Set();
  for (let i = 0; i < lines.length; i += 2) {
    assert.ok(lines[i].startsWith('en ') && lines[i + 1].startsWith('fr '), lines[i]);
    const english = lines[i].slice(3);
    assert.ok(!seen.has(english), `twice: ${english}`);
    seen.add(english);
    const numbers = (text) => (text.match(/\$\d/g) ?? []).sort().join(' ');
    assert.equal(numbers(lines[i + 1].slice(3)), numbers(english), english);
  }
});

test('a message in French: the sentence, its parts (types, words of Paragraph), then the words between quotes', () => {
  assert.equal(frenchMessage('expected "do" or ":" after the condition of the "if", found "show"'),
    '"faire" ou ":" est attendu après la condition du "si", trouvé "montre"');
  assert.equal(frenchMessage('"notes" is an array of int, it cannot receive a text'),
    '"notes" est un tableau de entier, il ne peut pas recevoir un texte');
  assert.equal(frenchMessage('unknown variable "totl" (did you mean "total"?)'), 'variable "totl" inconnue (voulais-tu dire "total" ?)');
  assert.equal(frenchMessage('"x" can be an int or nothing, never a text'), '"x" peut être un entier ou rien, jamais un texte');
  assert.equal(frenchMessage('"s" may have no value here: it only gets one inside the "if" at line 1'),
    '"s" peut ne pas avoir de valeur ici : il n\'en reçoit une que dans le "si" de la ligne 1');
  // a message the file does not have stays in English, with its words between quotes in French
  assert.equal(frenchMessage('something new about "show"'), 'something new about "montre"');
});

test('every error of tests/fixtures has its French sentence', () => {
  const dir = join(root, 'tests', 'fixtures');
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.parag'))) {
    if (!existsSync(join(dir, `${basename(file, '.parag')}.err`))) continue;
    try {
      compile(readFileSync(join(dir, file), 'utf8'), { file, dir });
    } catch (error) {
      if (!(error instanceof ParagraphError)) throw error;
      for (const e of [error, ...(error.others ?? [])]) {
        if (e.french) continue;
        assert.notEqual(frenchSentence(e.message), null, `${file}: ${e.message}`);
      }
    }
  }
});

test('a French program: its errors, its warnings and its values in French', () => {
  assert.throws(() => compile('bof langue = "fr" fin\nâge = 3\nâge = "x"\n', { file: 'a.parag' }), (error) => {
    assert.equal(error.message, '"âge" est entier (d\'après sa première valeur, ligne 2), il ne peut pas recevoir un texte');
    return true;
  });
  const warnings = [];
  compile('bof langue = "fr" fin\ndéfinis f avec n : rends n\nmontre 1\n', { file: 'a.parag', warnings });
  assert.deepEqual(warnings, ['la fonction "f" (ligne 2) n\'est jamais utilisée, elle n\'est donc ni vérifiée ni compilée']);
  // the program itself calls pg_french: the runtime speaks French, true is "vrai"
  const assembly = compile('bof langue = "fr" fin\nmontre vrai\n', { file: 'a.parag' });
  assert.match(assembly, /call _pg_french/);
  assert.match(assembly, /\.asciz "vrai"/);
  assert.doesNotMatch(compile('show true\n', { file: 'a.parag' }), /_pg_french/);
});
