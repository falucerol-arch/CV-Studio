import test from 'node:test';
import assert from 'node:assert/strict';
import { readThemePreference } from './theme.js';

test('explicit theme wins over OS and persists in the existing format', () => {
  assert.equal(readThemePreference({getItem:()=> 'false'}, true), 'light');
  assert.equal(readThemePreference({getItem:()=> 'true'}, false), 'dark');
});
test('absent, malformed or blocked storage uses the OS preference', () => {
  assert.equal(readThemePreference({getItem:()=> null}, true), 'dark');
  assert.equal(readThemePreference({getItem:()=> 'invalid'}, false), 'light');
  assert.equal(readThemePreference({getItem:()=> { throw Error(); }}, true), 'dark');
  assert.equal(readThemePreference(undefined, false), 'light');
});
