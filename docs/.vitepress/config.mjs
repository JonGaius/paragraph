import { defineConfig } from 'vitepress';
import { bundledThemes } from 'shiki';
import { grammar, withParagraphColors } from '../../editors/themes.mjs';

// Paragraph syntax highlighting: our grammar + the GitHub themes with the Paragraph palette on top.
const githubLight = (await bundledThemes['github-light']()).default;
const githubDark = (await bundledThemes['github-dark']()).default;

const GUIDE = [
        {
          text: 'Démarrer',
          items: [
            { text: 'Introduction', link: '/guide/introduction' },
            { text: 'Installer et lancer', link: '/guide/getting-started' },
          ],
        },
        {
          text: 'Apprendre Paragraph',
          collapsed: false,
          items: [
            { text: 'Bienvenue', link: '/learn/' },
            { text: '1. Premiers pas', link: '/learn/first-steps' },
            { text: '2. Valeurs et variables', link: '/learn/values' },
            { text: '3. Calculer et comparer', link: '/learn/calculations' },
            { text: '4. Le texte', link: '/learn/text' },
            { text: '5. Décider', link: '/learn/decisions' },
            { text: '6. Répéter', link: '/learn/loops' },
            { text: '7. Les fonctions', link: '/learn/functions' },
            { text: '8. Listes et dictionnaires', link: '/learn/collections' },
            { text: '9. Erreurs et tests', link: '/learn/errors' },
            { text: '10. Classes et objets', link: '/learn/objects' },
            { text: '11. Listes partagées, dates, documents', link: '/learn/built-ins' },
            { text: '12. Nombres et outils du quotidien', link: '/learn/numbers-and-tools' },
            { text: '13. Le programme et le système', link: '/learn/program-and-system' },
            { text: '14. Réagir et attendre', link: '/learn/react-and-wait' },
            { text: '15. Rien, ou quelque chose', link: '/learn/nothing' },
            { text: '16. Des objets qui se ressemblent', link: '/learn/abilities' },
            { text: '17. Explorer et déboguer', link: '/learn/shell' },
            { text: '18. Paragraph en français', link: '/learn/french' },
            { text: 'Bientôt', link: '/learn/coming-soon' },
          ],
        },
        {
          text: 'Vous venez d\u2019un autre langage ?',
          collapsed: false,
          items: [
            { text: 'Les différences', link: '/from/' },
            { text: 'Depuis Python', link: '/from/python' },
            { text: 'Depuis JavaScript', link: '/from/javascript' },
            { text: 'Depuis Java et C#', link: '/from/java' },
          ],
        },
      ];

// the reference: one page per theme, one card per word (docs/reference)
const REFERENCE = [
  {
    text: 'Référence',
    items: [
      { text: 'Vue d\u2019ensemble', link: '/reference/' },
      { text: 'Écrire un programme', link: '/reference/program' },
      { text: 'Valeurs et types', link: '/reference/values' },
      { text: 'Variables', link: '/reference/variables' },
      { text: 'Calculer et comparer', link: '/reference/calculations' },
      { text: 'Texte', link: '/reference/text' },
      { text: 'Décider', link: '/reference/decisions' },
      { text: 'Répéter', link: '/reference/loops' },
      { text: 'Fonctions et actions', link: '/reference/functions' },
      { text: 'Tableaux', link: '/reference/arrays' },
      { text: 'Dictionnaires', link: '/reference/maps' },
      { text: 'Classes et objets', link: '/reference/objects' },
      { text: 'Objets intégrés', link: '/reference/built-ins' },
      { text: 'Erreurs et tests', link: '/reference/errors' },
      { text: 'Le système et les fichiers', link: '/reference/system' },
      { text: 'Réagir et attendre', link: '/reference/react' },
      { text: 'La bibliothèque standard', link: '/reference/library' },
      { text: 'La commande paragraph', link: '/reference/commands' },
    ],
  },
];

export default defineConfig({
  lang: 'fr-FR',
  title: 'Paragraph',
  description: 'Paragraph, un langage de programmation qui se lit comme un livre : guide, référence et notes techniques',
  head: [['link', { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }]],
  cleanUrls: true,

  markdown: {
    languages: [{ ...grammar, name: 'paragraph', aliases: ['parag'] }],
    theme: {
      light: withParagraphColors(githubLight, 'light', 'paragraph-light'),
      dark: withParagraphColors(githubDark, 'dark', 'paragraph-dark'),
    },
    // Code blocks without a language are Paragraph code.
    defaultHighlightLang: 'paragraph',
  },
  lastUpdated: false,

  themeConfig: {
    logo: { light: '/logo.svg', dark: '/logo-dark.svg' },
    nav: [
      { text: 'Guide', link: '/guide/getting-started', activeMatch: '^/(guide|learn|from)/' },
      { text: 'Référence', link: '/reference/', activeMatch: '^/reference/' },
      { text: 'Notes techniques', link: '/internals/architecture', activeMatch: '^/internals/' },
      { text: 'Contribuer', link: '/contribute/', activeMatch: '^/contribute/' },
      {
        text: 'v1.6',
        items: [
          { text: 'Journal des versions', link: '/contribute/journal' },
          { text: 'Code source', link: 'https://github.com/JonGaius/paragraph' },
        ],
      },
    ],
    socialLinks: [{ icon: 'github', link: 'https://github.com/JonGaius/paragraph' }],
    editLink: {
      pattern: 'https://github.com/JonGaius/paragraph/edit/main/docs/:path',
      text: 'Modifier cette page sur GitHub',
    },

    sidebar: {
      '/guide/': GUIDE,
      '/learn/': GUIDE,
      '/from/': GUIDE,
      '/reference/': REFERENCE,
      '/internals/': [
        {
          text: 'Notes techniques',
          items: [
            { text: 'Vue d\u2019ensemble', link: '/internals/architecture' },
            { text: '1. Le lexer', link: '/internals/lexer' },
            { text: '2. Le parser', link: '/internals/parser' },
            { text: '3. Le vérificateur', link: '/internals/checker' },
            { text: '4. Le générateur d\u2019assembleur', link: '/internals/codegen' },
            { text: 'Le runtime en C', link: '/internals/runtime' },
            { text: 'La bibliothèque en Paragraph', link: '/internals/library' },
            { text: 'Les erreurs', link: '/internals/errors' },
            { text: 'Les tests', link: '/internals/tests' },
            { text: 'Le bootstrap', link: '/internals/bootstrap' },
          ],
        },
      ],
      '/contribute/': [
        {
          text: 'Contribuer',
          items: [
            { text: 'Comment contribuer', link: '/contribute/' },
            { text: 'Journal des versions', link: '/contribute/journal' },
            { text: 'Coloration du code', link: '/contribute/highlighting' },
            { text: 'Le logo', link: '/contribute/logo' },
          ],
        },
      ],
    },

    outline: { level: [2, 3], label: 'Sur cette page' },
    docFooter: { prev: 'Page précédente', next: 'Page suivante' },
    sidebarMenuLabel: 'Menu',
    returnToTopLabel: 'Retour en haut',
    darkModeSwitchLabel: 'Thème',
    search: { provider: 'local' },
  },
});
