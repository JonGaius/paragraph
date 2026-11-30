// Builds the VS Code extension files from the single sources in editors/:
//   - copies the grammar into vscode/syntaxes/
//   - generates two themes (Paragraph Dark / Light) = GitHub themes + the Paragraph palette
//   - writes the palette as default token colors, so .parag files are colored with any theme
//
// Run from the docs folder, which has shiki installed:  cd docs && npm run vscode

import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { grammar, withParagraphColors, paragraphTokenColors } from './themes.mjs';

const shikiEntry = new URL('../docs/node_modules/shiki/dist/index.mjs', import.meta.url);
const { bundledThemes } = await import(shikiEntry.href);

const out = new URL('vscode/', import.meta.url);
mkdirSync(new URL('syntaxes/', out), { recursive: true });
mkdirSync(new URL('themes/', out), { recursive: true });

writeFileSync(new URL('syntaxes/paragraph.tmLanguage.json', out), JSON.stringify(grammar, null, 2) + '\n');

const light = (await bundledThemes['github-light']()).default;
const dark = (await bundledThemes['github-dark']()).default;
writeFileSync(new URL('themes/paragraph-light.json', out), JSON.stringify(withParagraphColors(light, 'light', 'Paragraph Light'), null, 2) + '\n');
writeFileSync(new URL('themes/paragraph-dark.json', out), JSON.stringify(withParagraphColors(dark, 'dark', 'Paragraph Dark'), null, 2) + '\n');

// Default colors on top of any theme: dark palette by default, light palette for themes whose name contains "Light".
const pkgUrl = new URL('package.json', out);
const pkg = JSON.parse(readFileSync(pkgUrl, 'utf8'));
pkg.contributes.configurationDefaults = {
  'editor.tokenColorCustomizations': {
    textMateRules: paragraphTokenColors('dark'),
    '[*Light*]': { textMateRules: paragraphTokenColors('light') },
  },
};
writeFileSync(pkgUrl, JSON.stringify(pkg, null, 2) + '\n');

console.log('VS Code extension updated in editors/vscode/');
