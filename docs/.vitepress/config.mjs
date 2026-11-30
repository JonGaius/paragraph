import { defineConfig } from 'vitepress';
import { bundledThemes } from 'shiki';
import { grammar, withParagraphColors } from '../../editors/themes.mjs';

// Paragraph syntax highlighting: our grammar + the GitHub themes with the Paragraph palette on top.
const githubLight = (await bundledThemes['github-light']()).default;
const githubDark = (await bundledThemes['github-dark']()).default;

export default defineConfig({
  lang: 'fr-FR',
  title: 'Paragraph',
  description: 'Documentation interne du langage Paragraph et de son compilateur',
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
      { text: 'Apprendre', link: '/learn/' },
      { text: 'Depuis un autre langage', link: '/from/' },
      { text: 'Compilateur', link: '/internals/architecture' },
    ],

    sidebar: {
      '/from/': [
        {
          text: 'Vous venez d\u2019un autre langage ?',
          items: [
            { text: 'Les différences', link: '/from/' },
            { text: 'Depuis Python', link: '/from/python' },
            { text: 'Depuis JavaScript', link: '/from/javascript' },
            { text: 'Depuis Java et C#', link: '/from/java' },
          ],
        },
      ],
      '/learn/': [
        {
          text: 'Apprendre Paragraph',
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
          ],
        },
        {
          text: 'Référence',
          items: [
            { text: 'Bientôt', link: '/learn/coming-soon' },
          ],
        },
      ],
      '/': [
        {
          text: 'Guide',
          items: [
            { text: 'Introduction', link: '/guide/introduction' },
            { text: 'Démarrer', link: '/guide/getting-started' },
            { text: 'Coloration du code', link: '/guide/highlighting' },
            { text: 'Journal', link: '/guide/journal' },
            { text: 'Le logo', link: '/guide/logo' },
          ],
        },
        {
          text: 'Comment marche le compilateur',
          items: [
            { text: 'Vue d\u2019ensemble', link: '/internals/architecture' },
            { text: '1. Le lexer', link: '/internals/lexer' },
            { text: '2. Le parser', link: '/internals/parser' },
            { text: '2b. Le vérificateur', link: '/internals/checker' },
            { text: '3. Le générateur d\u2019assembleur', link: '/internals/codegen' },
            { text: 'Le runtime en C', link: '/internals/runtime' },
            { text: 'La bibliothèque en Paragraph', link: '/internals/library' },
            { text: 'Les erreurs', link: '/internals/errors' },
            { text: 'Les tests', link: '/internals/tests' },
            { text: 'Le bootstrap', link: '/internals/bootstrap' },
          ],
        },
        {
          text: 'Le langage',
          items: [
            { text: 'Apprendre Paragraph', link: '/learn/' },
            { text: 'Depuis un autre langage', link: '/from/' },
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
