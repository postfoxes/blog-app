import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commitProblems } from '../scripts/check-live.mjs';

const commit = (names, email = '1+a@users.noreply.github.com') => ({ sha: 'a'.repeat(40), commit: { author: { email }, committer: { email } }, files: names.map(filename => ({ filename })) });

test('commit yang mencampur berkas dua app atau memuat email asli dilaporkan', () => {
  assert.deepEqual(commitProblems(commit(['blog/site.json', 'blog/posts/a.json'])), []);
  assert.deepEqual(commitProblems(commit(['cinescope/reviews.json'])), []);
  assert.match(commitProblems(commit(['cinescope/reviews.json', 'blog/site.json'])).join(), /sekaligus/);
  assert.match(commitProblems(commit(['cinescope/reviews.json', 'index.html'])).join(), /di luar foldernya/);
  assert.deepEqual(commitProblems(commit(['sampul/reviews.json', 'sampul/lists.json'])), []);
  assert.match(commitProblems(commit(['sampul/reviews.json', 'cinescope/reviews.json'])).join(), /Sampul dan Cinescope sekaligus/);
  assert.match(commitProblems(commit(['sampul/reviews.json', 'README.md'])).join(), /Sampul mengubah berkas di luar foldernya/);
  const [bad] = commitProblems(commit(['cinescope/reviews.json'], 'orang@example.com'));
  assert.ok(/email asli/.test(bad) && !bad.includes('orang'));
});
