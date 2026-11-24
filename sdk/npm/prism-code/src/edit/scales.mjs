// The scales of an on-screen edit, apart so a page imports them with nothing else (source.mjs says what they are).
/**
 * The scales an on-screen edit steps through, as tokens: the names and values of the design system's catalogue
 * (DK-54, src/design/tokens.mjs on its branch). A page that defines a token of the same name keeps its own value; a
 * page that loads the design system's prism.css has them all; any other page gets each one it uses declared once in
 * the block.
 */
export const SCALES = Object.freeze({
  'font-size': [['--text-xs', '0.75rem'], ['--text-sm', '0.875rem'], ['--text-base', '1rem'], ['--text-lg', '1.125rem'], ['--text-xl', '1.25rem'], ['--text-2xl', '1.5rem'], ['--text-3xl', '1.875rem'], ['--text-4xl', '2.25rem'], ['--text-5xl', '3rem'], ['--text-6xl', '4rem']],
  padding: [['--space-0', '0'], ['--space-1', '0.25rem'], ['--space-2', '0.5rem'], ['--space-3', '0.75rem'], ['--space-4', '1rem'], ['--space-5', '1.25rem'], ['--space-6', '1.5rem'], ['--space-8', '2rem'], ['--space-10', '2.5rem'], ['--space-12', '3rem'], ['--space-16', '4rem']],
  'border-radius': [['--radius-none', '0'], ['--radius-sm', '0.375rem'], ['--radius-md', '0.5rem'], ['--radius-lg', '0.625rem'], ['--radius-xl', '0.875rem'], ['--radius-full', '9999px']],
  'font-weight': [['--weight-normal', '400'], ['--weight-medium', '500'], ['--weight-semibold', '600'], ['--weight-bold', '700']],
});

