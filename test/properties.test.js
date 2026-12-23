import test from 'node:test';
import assert from 'node:assert/strict';
import { PROPERTIES, homesAt, isShared, pathOf, placesOf } from '../lib/properties.ts';
import { SAMPLE, homeOf } from '../lib/site.ts';

const home = (slug, property) => ({ id: slug, slug, settings: { home: { property } }, blocks: [] });
const [one, hacienda] = PROPERTIES;

test('the switch between properties appears only once both have a home', () => {
  const a = home('a', 'one'), b = home('b', 'hacienda'), c = home('c', 'hacienda'), plain = home('p');
  assert.deepEqual(placesOf([a]), [one]); assert.deepEqual(placesOf([a, b]), [one, hacienda]); assert.deepEqual(placesOf([]), []);
  assert.deepEqual(homesAt([a, b, plain], one), [a, plain]); // a home that names no property stays on the front page
  assert.deepEqual([pathOf(a, [a]), pathOf(b, [b]), pathOf(a, [a, b]), pathOf(b, [a, b])], ['/', '/', '/', '/hacienda']);
  assert.deepEqual([pathOf(b, [a, b, c]), pathOf(a, [a, b, c])], ['/homes/b', '/']);
});

test('a private plunge pool and terrace stay with the rooms; only photos named as shared go under the building', () => {
  const { photos } = homeOf(SAMPLE);
  assert.ok(photos.some(p => p.name === 'Plunge pool'));
  assert.deepEqual(photos.filter(isShared), []);
  assert.ok(isShared({ name: 'Shared pool' }));
});
