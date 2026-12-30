import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { themeUpdate } from '../server/validation.js';

describe('themes', () => {
  const offered = [...readFileSync('src/context/ThemeContext.jsx', 'utf8').matchAll(/\{ id: '(\w+)', name/g)].map(m => m[1]);

  it('offers three, and the server accepts each one', () => {
    expect(offered).toEqual(['mastery', 'oceanic', 'enso']);
    for (const theme of offered) expect(themeUpdate.parse({ theme })).toEqual({ theme });
  });
  it('refuses a theme that does not exist', () => {
    expect(() => themeUpdate.parse({ theme: 'nope' })).toThrow();
  });
});
