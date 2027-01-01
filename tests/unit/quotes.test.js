import test from 'node:test';
import assert from 'node:assert/strict';
import { pickQuote, QUOTES } from '../../src/quotes.js';

test('quotes are unique, attributed and always resolve to a real entry', () => {
  assert.equal(new Set(QUOTES.map(([text]) => text)).size, QUOTES.length);
  for (const [text, author] of QUOTES) {
    assert.ok(text.length >= 6 && text.length <= 60, text);
    assert.ok(author.length >= 2 && author.length <= 24, author);
    assert.doesNotMatch(text, /[<>“”]/);
  }
  const shown = ([text, author]) => `“${text}” — ${author}`;
  assert.equal(pickQuote(() => 0), shown(QUOTES[0]));
  assert.equal(pickQuote(() => 0.999), shown(QUOTES.at(-1)));
});
