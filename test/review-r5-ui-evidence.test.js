// Exercise 5, review R5 (Radostin) said docs/UI.md names 10 screenshots but docs/ui/ holds only 3.
// All 10 have been in git since b86d28d (2026-12-03), before the reviewed commit 6757ce4:
// `git ls-tree --name-only 6757ce4 docs/ui/` lists them. This test keeps it true: every picture
// UI.md names is in the repository and is a PNG. It passes; it is the evidence for the dispute.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const path = require('node:path');

const DOCS = path.join(__dirname, '..', 'docs');
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

test('R5 every screenshot docs/UI.md names is in docs/ui/ and is a PNG', () => {
  const named = [...new Set(readFileSync(path.join(DOCS, 'UI.md'), 'utf8').match(/ui\/[a-z0-9-]+\.png/g))];
  assert.equal(named.length, 10, 'UI.md names ten screenshots');
  for (const name of named) {
    const file = path.join(DOCS, name);
    assert.ok(existsSync(file), `${name} is missing`);
    assert.deepEqual(readFileSync(file).subarray(0, 8), PNG, `${name} is not a PNG`);
  }
});
