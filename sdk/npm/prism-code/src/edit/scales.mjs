// The scales of an on-screen edit, apart so a page imports them with nothing else (source.mjs says what they are).
/**
 * The scales an on-screen edit steps through, as tokens. A page that defines a token of the same name keeps its own
 * value; one that does not gets it declared once in the block. When the app has a design system, its tokens replace
 * these (docs/proposals/on-screen-edit.md).
 */
export const SCALES = Object.freeze({
  'font-size': [['--text-xs', '.75rem'], ['--text-sm', '.875rem'], ['--text-base', '1rem'], ['--text-lg', '1.125rem'], ['--text-xl', '1.25rem'], ['--text-2xl', '1.5rem'], ['--text-3xl', '1.875rem'], ['--text-4xl', '2.25rem'], ['--text-5xl', '3rem']],
  padding: [['--space-0', '0'], ['--space-1', '.25rem'], ['--space-2', '.5rem'], ['--space-3', '.75rem'], ['--space-4', '1rem'], ['--space-5', '1.25rem'], ['--space-6', '1.5rem'], ['--space-8', '2rem'], ['--space-10', '2.5rem']],
  'border-radius': [['--radius-none', '0'], ['--radius-xs', '.25rem'], ['--radius-sm', '.5rem'], ['--radius-md', '.75rem'], ['--radius', '.875rem'], ['--radius-lg', '1.25rem'], ['--radius-full', '999px']],
});

