import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../server.js', import.meta.url), 'utf8');
const start = source.indexOf('const LOGIN_PAGE = `') + 'const LOGIN_PAGE = `'.length;
const page = source.slice(start, source.indexOf('`;', start));
const style = page.slice(page.indexOf('<style>') + 7, page.indexOf('</style>'));

test('login page is a complete document that the template literal cannot break', () => {
  assert.ok(start > 20 && page.startsWith('<!doctype html>') && page.trimEnd().endsWith('</html>'));
  assert.doesNotMatch(page, /`|\$\{/);
  assert.match(page, /<input id="pw" type="password" autocomplete="current-password"/);
});

test('login page allows pinch zoom and has a touch-sized password field', () => {
  const viewport = page.match(/<meta name="viewport" content="([^"]+)"/)[1];
  assert.doesNotMatch(viewport, /user-scalable|maximum-scale/);
  assert.match(style, /input\{[^}]*font-size:16px;min-height:44px/);
});

test('fog and grain move only when motion is allowed, with transform alone', () => {
  const motionQuery = style.match(/@media \(prefers-reduced-motion:no-preference\)\{(.*)\}\}/)[1] + '}';
  assert.match(motionQuery, /body::after\{animation:fog /);
  assert.match(motionQuery, /body::before\{animation:grain /);
  const outside = style.replace(/@media \(prefers-reduced-motion:no-preference\)\{.*\}\}/, '');
  assert.doesNotMatch(outside, /animation:/);
  for (const frames of style.match(/@keyframes [a-z]+\{.*\}\}/g)) {
    const properties = [...frames.matchAll(/\{([a-z-]+):/g)].map(match => match[1]);
    assert.ok(properties.length > 0 && properties.every(property => property === 'transform'), frames.slice(0, 40));
  }
  assert.match(style, /body::(before|after)\{[^}]*pointer-events:none/);
});

test('login page loads nothing from another origin', () => {
  const urls = [...page.matchAll(/(?:src|href)=["']([^"']+)|url\(['"]?([^'")]+)/g)].map(match => match[1] || match[2]);
  assert.ok(urls.length >= 4);
  // "%23n" is the grain SVG pointing at its own filter (#n), inside the data URI.
  for (const url of urls) assert.ok(url.startsWith('/') && !url.startsWith('//') || url.startsWith('data:image/svg+xml') || url === '%23n', url);
});
