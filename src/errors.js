// Errors shared by every stage of the compiler (lexer, parser, code generator).
// Golden rule n°3: every error gives the line, the column, and what was expected.

export class ParagraphError extends Error {
  /**
   * @param {string} message  Human message, in plain English.
   * @param {{ line: number, column: number, file?: string }} position  1-based position in the source;
   *   `file` when the error is in another file (one used with "use").
   */
  constructor(message, position) {
    super(message);
    this.name = 'ParagraphError';
    this.line = position.line;
    this.column = position.column;
    if (position.file) this.file = position.file;
  }
}

/**
 * Formats an error with the faulty line and a caret under the column.
 *
 *   Error at line 2, column 9: expected a number after "+"
 *     show 2 +
 *             ^
 *
 * @param {ParagraphError} error
 * @param {string} source  The whole program text.
 * @param {string} [file]  File name, shown when known.
 */
export function formatError(error, source, file) {
  // Several errors (v0.17): the first one carries the others.
  if (error.others?.length) {
    const all = [error, ...error.others].map((e) => formatOne(e, source, file));
    return `${all.join('\n')}\n${all.length} ${error.french ? 'erreurs' : 'errors'}`;
  }
  return formatOne(error, source, file);
}

function formatOne(error, source, file) {
  // An error in a file used with "use" carries its own file name and text.
  if (error.file && error.source !== undefined) {
    source = error.source;
    file = error.file;
  }
  if (error.french) {
    // a program written in French (v1.9)
    const at = file ? `Erreur dans ${file}, ligne ${error.line}` : `Erreur à la ligne ${error.line}`;
    const text = source.split('\n')[error.line - 1] ?? '';
    return `${at}, colonne ${error.column} : ${error.message}\n  ${text}\n  ${' '.repeat(Math.max(0, error.column - 1))}^`;
  }
  const where = file ? `${file}, line ${error.line}` : `line ${error.line}`;
  const lineText = source.split('\n')[error.line - 1] ?? '';
  const caret = ' '.repeat(Math.max(0, error.column - 1)) + '^';
  return `Error at ${where}, column ${error.column}: ${error.message}\n  ${lineText}\n  ${caret}`;
}
