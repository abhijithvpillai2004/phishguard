// Pure JavaScript forward pass of the v6 BiLSTM-Transformer URL classifier (inference only).
const tk = require("./tokenize");
const weightsB64 = require("./weights_data");
const manifest = require("./weights.json");
const vocabJson = require("./vocab.json");
const cfgJson = require("./config.json");

let cache = null;

function load() {
  if (cache) return cache;
  // Decode into a fresh, aligned buffer so it can be viewed as float32.
  const raw = Buffer.from(weightsB64, "base64");
  const all = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  const W = {};
  for (const [k, m] of Object.entries(manifest)) {
    const n = m.shape.reduce((a, b) => a * b, 1);
    W[k] = all.subarray(m.offset, m.offset + n);
  }
  cache = { W, charVocab: vocabJson.char, wordVocab: vocabJson.word, threshold: cfgJson.threshold };
  return cache;
}

const sig = (x) => 1 / (1 + Math.exp(-x));

// x: Float32Array T*inp ; W: inp x 4u ; U: u x 4u ; b: 4u
function lstm(x, T, inp, Wk, U, b, units, reverse) {
  const g4 = units * 4;
  const out = new Float32Array(T * units);
  const h = new Float32Array(units), c = new Float32Array(units), z = new Float32Array(g4);
  for (let s = 0; s < T; s++) {
    const t = reverse ? T - 1 - s : s;
    z.set(b);
    const xo = t * inp;
    for (let i = 0; i < inp; i++) {
      const v = x[xo + i]; if (v === 0) continue;
      const ro = i * g4;
      for (let j = 0; j < g4; j++) z[j] += v * Wk[ro + j];
    }
    for (let i = 0; i < units; i++) {
      const v = h[i]; if (v === 0) continue;
      const ro = i * g4;
      for (let j = 0; j < g4; j++) z[j] += v * U[ro + j];
    }
    for (let j = 0; j < units; j++) {
      const ig = sig(z[j]), fg = sig(z[units + j]), gg = Math.tanh(z[2 * units + j]), og = sig(z[3 * units + j]);
      c[j] = fg * c[j] + ig * gg;
      h[j] = og * Math.tanh(c[j]);
    }
    out.set(h, t * units);
  }
  return out;
}

function dense(x, T, inp, K, b, outd, relu) {
  const y = new Float32Array(T * outd);
  for (let t = 0; t < T; t++) {
    const yo = t * outd;
    for (let j = 0; j < outd; j++) y[yo + j] = b[j];
    for (let i = 0; i < inp; i++) {
      const v = x[t * inp + i]; if (v === 0) continue;
      const ro = i * outd;
      for (let j = 0; j < outd; j++) y[yo + j] += v * K[ro + j];
    }
    if (relu) for (let j = 0; j < outd; j++) if (y[yo + j] < 0) y[yo + j] = 0;
  }
  return y;
}

function layernorm(x, T, d, g, b) {
  const y = new Float32Array(T * d);
  for (let t = 0; t < T; t++) {
    let m = 0; for (let i = 0; i < d; i++) m += x[t * d + i]; m /= d;
    let v = 0; for (let i = 0; i < d; i++) { const q = x[t * d + i] - m; v += q * q; } v /= d;
    const inv = 1 / Math.sqrt(v + 1e-6);
    for (let i = 0; i < d; i++) y[t * d + i] = (x[t * d + i] - m) * inv * g[i] + b[i];
  }
  return y;
}

// multi-head attention, 4 heads, key_dim 16, model dim 64. kernels laid out (64,H*K) / (H*K,64)
function mha(x, T, W, p) {
  const D = 64, H = 4, K = 16, HK = 64;
  const q = dense(x, T, D, W[p + "q_k"], W[p + "q_b"], HK, false);
  const k = dense(x, T, D, W[p + "k_k"], W[p + "k_b"], HK, false);
  const v = dense(x, T, D, W[p + "v_k"], W[p + "v_b"], HK, false);
  const ctx = new Float32Array(T * HK), sc = new Float32Array(T);
  const scale = 1 / Math.sqrt(K);
  for (let h = 0; h < H; h++) for (let t = 0; t < T; t++) {
    let mx = -Infinity;
    for (let s = 0; s < T; s++) {
      let a = 0; for (let i = 0; i < K; i++) a += q[t * HK + h * K + i] * k[s * HK + h * K + i];
      a *= scale; sc[s] = a; if (a > mx) mx = a;
    }
    let sum = 0; for (let s = 0; s < T; s++) { sc[s] = Math.exp(sc[s] - mx); sum += sc[s]; }
    for (let s = 0; s < T; s++) {
      const w = sc[s] / sum;
      for (let i = 0; i < K; i++) ctx[t * HK + h * K + i] += w * v[s * HK + h * K + i];
    }
  }
  return dense(ctx, T, HK, W[p + "o_k"], W[p + "o_b"], D, false);
}

function block(x, T, W, p) {
  const D = 64;
  const a = mha(x, T, W, p + "mha.");
  const r1 = new Float32Array(T * D); for (let i = 0; i < r1.length; i++) r1[i] = x[i] + a[i];
  const y = layernorm(r1, T, D, W[p + "ln1.0"], W[p + "ln1.1"]);
  const f = dense(dense(y, T, D, W[p + "d1.0"], W[p + "d1.1"], 128, true), T, 128, W[p + "d2.0"], W[p + "d2.1"], D, false);
  const r2 = new Float32Array(T * D); for (let i = 0; i < r2.length; i++) r2[i] = y[i] + f[i];
  return layernorm(r2, T, D, W[p + "ln2.0"], W[p + "ln2.1"]);
}

function forward(W, chars, words) {
  const TC = chars.length, TW = words.length, D = 64;
  // char stream
  let c = new Float32Array(TC * D);
  for (let t = 0; t < TC; t++) c.set(W.char_emb.subarray(chars[t] * D, chars[t] * D + D), t * D);
  const f1 = lstm(c, TC, 64, W["bi1.f.W"], W["bi1.f.U"], W["bi1.f.b"], 64, false);
  const r1 = lstm(c, TC, 64, W["bi1.b.W"], W["bi1.b.U"], W["bi1.b.b"], 64, true);
  const c1 = new Float32Array(TC * 128);
  for (let t = 0; t < TC; t++) { c1.set(f1.subarray(t * 64, t * 64 + 64), t * 128); c1.set(r1.subarray(t * 64, t * 64 + 64), t * 128 + 64); }
  const f2 = lstm(c1, TC, 128, W["bi2.f.W"], W["bi2.f.U"], W["bi2.f.b"], 64, false);
  const r2 = lstm(c1, TC, 128, W["bi2.b.W"], W["bi2.b.U"], W["bi2.b.b"], 64, true);
  const cvec = new Float32Array(128);
  cvec.set(f2.subarray((TC - 1) * 64, TC * 64), 0);
  cvec.set(r2.subarray(0, 64), 64);
  // word stream
  let w = new Float32Array(TW * D);
  for (let t = 0; t < TW; t++) for (let i = 0; i < D; i++) w[t * D + i] = W.word_emb[words[t] * D + i] + W.pos_emb[t * D + i];
  w = block(w, TW, W, "blk1.");
  w = block(w, TW, W, "blk2.");
  const wvec = new Float32Array(D);
  for (let t = 0; t < TW; t++) for (let i = 0; i < D; i++) wvec[i] += w[t * D + i] / TW;
  const x = new Float32Array(192); x.set(cvec, 0); x.set(wvec, 128);
  const h = dense(x, 1, 192, W["fc.0"], W["fc.1"], 64, true);
  const o = dense(h, 1, 64, W["out.0"], W["out.1"], 1, false);
  return sig(o[0]);
}

function score(url) {
  const m = load();
  const chars = tk.encode(tk.charTokens(url), m.charVocab, tk.CHAR_MAXLEN);
  const words = tk.encode(tk.wordTokens(url), m.wordVocab, tk.WORD_MAXLEN);
  return forward(m.W, chars, words);
}

function threshold() { return load().threshold; }

module.exports = { load, score, threshold, forward };
