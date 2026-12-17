// Ticket text -> links -> rule layer -> model score -> verdict (port of pipeline.py).
const tk = require("./tokenize");
const model = require("./model");
const POPULAR = require("./popular");

const MAX_URLS = 20;
const TRAIL = ".,;:!?'\"]}>";
const URL_RE = /https?:\/\/[^\s<>"'`\\]+/gi;
const WWW_RE = /(?<![\w/.@-])www\.[^\s<>"'`\\]+/gi;
const DEFANGED_RE = /(?<![\w/.@\]-])[a-z0-9-]+(?:\[\.\][a-z0-9-]+)+(?:\/[^\s<>"'`\\]*)?/gi;

function refang(text) {
  return String(text)
    .replace(/hxxp/gi, "http")
    .replace(/\[:?\/\/\]|\[:\]\/\//g, "://")
    .replace(/\[\s*(?:\.|dot)\s*\]|\(\s*(?:\.|dot)\s*\)/gi, ".");
}

function clean(u) {
  u = u.trim();
  while (u && TRAIL.includes(u[u.length - 1])) u = u.slice(0, -1);
  const count = (s, ch) => s.split(ch).length - 1;
  while (u.endsWith(")") && count(u, ")") > count(u, "(")) u = u.slice(0, -1);
  return u;
}

// Collect text and link targets from a Jira ADF document (object or JSON string).
function textFromAdf(node) {
  if (typeof node === "string") {
    try { node = JSON.parse(node); } catch (e) { return node; }
  }
  const out = [];
  (function walk(n) {
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n && typeof n === "object") {
      if (typeof n.text === "string") out.push(n.text);
      const attrs = n.attrs || {};
      for (const k of ["href", "url"]) if (typeof attrs[k] === "string") out.push(attrs[k]);
      for (const m of n.marks || []) {
        const href = (m.attrs || {}).href;
        if (typeof href === "string") out.push(href);
      }
      for (const v of Object.values(n)) if (v && typeof v === "object") walk(v);
    }
  })(node);
  return out.join("\n");
}

function extractUrls(text, maxUrls = MAX_URLS) {
  if (typeof text !== "string") text = textFromAdf(text);
  else if (text.trimStart().startsWith("{") && text.slice(0, 200).includes('"type"')) text = textFromAdf(text);
  const raw = refang(text);
  const found = [];
  for (const m of raw.matchAll(URL_RE)) found.push([m.index, m[0]]);
  for (const m of raw.matchAll(WWW_RE)) found.push([m.index, "https://" + m[0]]);
  for (const m of text.matchAll(DEFANGED_RE)) found.push([m.index, "https://" + refang(m[0])]);
  found.sort((a, b) => a[0] - b[0]);
  const seen = new Set(), urls = [];
  for (const [, raw0] of found) {
    const u = clean(raw0);
    const key = u.toLowerCase().replace(/\/+$/, "");
    if (u.length > 8 && !seen.has(key)) { seen.add(key); urls.push(u); }
  }
  return urls.slice(0, maxUrls);
}

function editDistance(a, b, cap = 3) {
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++)
      cur.push(Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] !== b[j - 1] ? 1 : 0)));
    prev = cur;
  }
  return prev[prev.length - 1];
}

function parse(url) {
  const s = url.includes("://") ? url.slice(url.indexOf("://") + 3) : url;
  const p = tk.split(s);
  const host = tk.hostname(p.netloc);
  const frag = s.includes("#") && s.slice(s.indexOf("#") + 1).length > 0;
  const bare = (p.path === "" || p.path === "/") && !p.query && !frag;
  return { netloc: p.netloc, host, bare };
}

class Pipeline {
  // opts: allow (Set of extra trusted registered domains), block (Set), scorer, threshold
  constructor(opts = {}) {
    this.scorer = opts.scorer || model.score;
    this.threshold = opts.threshold !== undefined ? opts.threshold : model.threshold();
    this.allow = new Set(POPULAR);
    this.userAllow = new Set((opts.allow || []).map((d) => d.toLowerCase()));
    this.block = new Set((opts.block || []).map((d) => d.toLowerCase()));
    this.brands = [];
    for (const d of POPULAR) {
      const lab = d.split(".")[0];
      if (lab.length >= 6 && !this.brands.includes(lab)) this.brands.push(lab);
      if (this.brands.length >= 1000) break;
    }
  }

  lookalike(rd) {
    const label = rd.split(".")[0];
    const tokens = label.split(/[-_.]/).filter(Boolean);
    for (const b of this.brands) {
      if (label === b) continue;
      if (label.includes(b)) return `contains the brand name '${b}' but is not ${b}`;
      for (const t of tokens) {
        if (t.length < 5) continue;
        const limit = b.length >= 8 ? 2 : 1;
        if (t !== b && editDistance(t, b, limit) <= limit) return `looks like the brand '${b}' (misspelling)`;
      }
    }
    return null;
  }

  check(url) {
    const { netloc, host, bare } = parse(url);
    const res = { url, host, verdict: "", reason: "", score: null };
    const rd = tk.registeredDomain(url);

    if (this.block.has(rd)) { res.verdict = "blocked"; res.reason = `${rd} is on your block list`; return res; }
    if (this.userAllow.has(rd)) { res.verdict = "allowed"; res.reason = `${rd} is on your allow list`; return res; }
    if (netloc.includes("@")) { res.verdict = "suspicious"; res.reason = "user@host trick: the real host is after the @"; return res; }
    if (host.includes("xn--")) { res.verdict = "suspicious"; res.reason = "punycode host (possible look-alike characters)"; return res; }

    const popular = this.allow.has(rd);
    if (bare) {
      if (popular) { res.verdict = "safe"; res.reason = `bare link on popular domain ${rd}`; return res; }
      const look = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ? null : this.lookalike(rd);
      if (look) { res.verdict = "suspicious"; res.reason = look; }
      else { res.verdict = "unverified"; res.reason = "bare link on an unknown domain; the model cannot judge it, check domain age/reputation"; }
      return res;
    }
    const s = this.scorer(url);
    res.score = Math.round(s * 10000) / 10000;
    if (s >= this.threshold && popular) {
      // Trusted domain: the path alone pushed the score up. Do not alarm, but do not call it safe either.
      res.verdict = "unverified";
      res.score = null; // a trusted site: showing the raw score would only confuse
      res.reason = `${rd} is a well-known site. Shared links on trusted sites can still be abused, so check who sent it.`;
    } else if (s >= this.threshold) {
      res.verdict = "likely_phishing"; res.reason = `model score ${s.toFixed(2)} >= ${this.threshold.toFixed(2)}`;
    } else {
      const look = popular ? null : this.lookalike(rd);
      if (look) { res.verdict = "suspicious"; res.reason = look + ` (model score ${s.toFixed(2)} is low)`; }
      else { res.verdict = "ok"; res.reason = `model score ${s.toFixed(2)}`; }
    }
    return res;
  }

  scan(text, maxUrls = MAX_URLS) { return extractUrls(text, maxUrls).map((u) => this.check(u)); }
}

module.exports = { Pipeline, extractUrls, refang, textFromAdf, MAX_URLS };
