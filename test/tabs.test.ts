import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tabForKey } from '../src/tabs.ts';

test('tab arrows move one tab and wrap at the ends', () => {
  assert.equal(tabForKey('moves', 'ArrowRight'), 'statistics');
  assert.equal(tabForKey('statistics', 'ArrowLeft'), 'moves');
  assert.equal(tabForKey('moves', 'ArrowLeft'), 'about');
  assert.equal(tabForKey('about', 'ArrowRight'), 'moves');
});

test('Home and End select the first and last tabs; other keys stay native', () => {
  assert.equal(tabForKey('statistics', 'Home'), 'moves');
  assert.equal(tabForKey('statistics', 'End'), 'about');
  assert.equal(tabForKey('moves', ' '), undefined);
  assert.equal(tabForKey('about', 'Tab'), undefined);
});
