"""Numpy re-implementation of the v6 hybrid model (inference only). Verified against TensorFlow."""
import json, os, sys
import numpy as np

sig = lambda x: 1.0 / (1.0 + np.exp(-x))


def layernorm(x, g, b, eps=1e-6):
    m = x.mean(-1, keepdims=True)
    v = ((x - m) ** 2).mean(-1, keepdims=True)
    return (x - m) / np.sqrt(v + eps) * g + b


def lstm(x, W, U, b, reverse=False):
    """x: (T, in). Keras LSTM, gate order i, f, c, o. Returns all hidden states (T, units)."""
    T, units = x.shape[0], U.shape[0]
    h = np.zeros(units, np.float32); c = np.zeros(units, np.float32)
    out = np.zeros((T, units), np.float32)
    zx = x @ W + b
    order = range(T - 1, -1, -1) if reverse else range(T)
    for t in order:
        z = zx[t] + h @ U
        i, f, g, o = np.split(z, 4)
        c = sig(f) * c + sig(i) * np.tanh(g)
        h = sig(o) * np.tanh(c)
        out[t] = h
    return out


def mha(x, p, heads=4):
    q = np.einsum("td,dhk->thk", x, p["q_k"]) + p["q_b"]
    k = np.einsum("td,dhk->thk", x, p["k_k"]) + p["k_b"]
    v = np.einsum("td,dhk->thk", x, p["v_k"]) + p["v_b"]
    s = np.einsum("thk,shk->hts", q, k) / np.sqrt(q.shape[-1])
    s = np.exp(s - s.max(-1, keepdims=True)); s /= s.sum(-1, keepdims=True)
    ctx = np.einsum("hts,shk->thk", s, v)
    return np.einsum("thk,hkd->td", ctx, p["o_k"]) + p["o_b"]


def block(x, P):
    a = mha(x, P["mha"])
    x = layernorm(x + a, *P["ln1"])
    f = np.maximum(x @ P["d1"][0] + P["d1"][1], 0) @ P["d2"][0] + P["d2"][1]
    return layernorm(x + f, *P["ln2"])


def forward(W, chars, words):
    c = W["char_emb"][chars]
    for lay, last in (("bi1", False), ("bi2", True)):
        f = lstm(c, *W[lay]["f"]); r = lstm(c, *W[lay]["b"], reverse=True)
        c = np.concatenate([f[-1], r[0]]) if last else np.concatenate([f, r], axis=-1)
    w = W["word_emb"][words] + W["pos_emb"]
    w = block(w, W["blk1"]); w = block(w, W["blk2"])
    w = w.mean(0)
    x = np.concatenate([c, w])
    x = np.maximum(x @ W["fc"][0] + W["fc"][1], 0)
    return float(sig(x @ W["out"][0] + W["out"][1])[0])
