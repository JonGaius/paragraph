// Turns editors/colors.json into theme rules, and merges them into an existing theme.
// Used by the VitePress config (docs) and by the VS Code theme generator.

import { readFileSync } from 'node:fs';

const here = new URL('.', import.meta.url);

export const grammar = JSON.parse(readFileSync(new URL('paragraph.tmLanguage.json', here), 'utf8'));
export const colors = JSON.parse(readFileSync(new URL('colors.json', here), 'utf8'));

/**
 * @param {'dark' | 'light'} mode
 * @returns {{ name: string, scope: string[], settings: { foreground: string, fontStyle?: string } }[]}
 */
export function paragraphTokenColors(mode) {
  return colors.rules.map((rule) => ({
    name: `Paragraph: ${rule.name}`,
    scope: rule.scope,
    settings: {
      foreground: rule[mode],
      ...(rule.fontStyle ? { fontStyle: rule.fontStyle } : {}),
    },
  }));
}

/**
 * Returns a copy of `baseTheme` with the Paragraph rules added at the end (so they win).
 * @param {any} baseTheme  A VS Code / Shiki theme object.
 * @param {'dark' | 'light'} mode
 * @param {string} name
 */
export function withParagraphColors(baseTheme, mode, name) {
  return {
    ...baseTheme,
    name,
    displayName: name,
    tokenColors: [...(baseTheme.tokenColors ?? baseTheme.settings ?? []), ...paragraphTokenColors(mode)],
  };
}
