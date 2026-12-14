// Run with:  npm test
// Checks the JavaScript model against scores produced by the original TensorFlow model,
// and the link-checking rules against the reference implementation.
const test = require('node:test');
const assert = require('node:assert');
const tk = require('../src/ml/tokenize');
const model = require('../src/ml/model');
const { Pipeline, extractUrls } = require('../src/ml/pipeline');

const modelCases = require('./model_cases.json');
const pipelineCases = require('./pipeline_cases.json');

test('tokenizer matches the reference on every case', () => {
  for (const c of modelCases) {
    assert.deepStrictEqual(tk.wordTokens(c.url), c.cw, c.url);
    assert.strictEqual(tk.registeredDomain(c.url), c.dom, c.url);
  }
});

test('JavaScript model reproduces the TensorFlow scores', () => {
  let worst = 0;
  for (const c of modelCases) worst = Math.max(worst, Math.abs(model.score(c.url) - c.score));
  assert.ok(worst < 1e-5, `largest difference ${worst}`);
});

test('verdicts match the reference pipeline', () => {
  const pl = new Pipeline();
  for (const c of pipelineCases) {
    const got = pl.scan(c.text).map((r) => [r.url, r.verdict]);
    const want = c.res.map((r) => [r.url, r.verdict]);
    assert.deepStrictEqual(got, want, c.text.slice(0, 60));
  }
});

test('defanged links are found', () => {
  assert.deepStrictEqual(extractUrls('see hxxp://evil[.]example[.]com/login now'), ['http://evil.example.com/login']);
});

test('allow and block lists override the model', () => {
  const pl = new Pipeline({ allow: ['evil.top'], block: ['github.com'] });
  assert.strictEqual(pl.check('http://paypal.com.evil.top/x').verdict, 'allowed');
  assert.strictEqual(pl.check('https://github.com/login').verdict, 'blocked');
});
