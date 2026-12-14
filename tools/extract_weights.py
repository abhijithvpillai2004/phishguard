import sys, pickle
sys.path.insert(0, "/home/claude/svc/service")
import numpy as np, tensorflow as tf
from model import PositionalEmbedding
m = tf.keras.models.load_model("/home/claude/svc/service/model/model.keras", custom_objects={"PositionalEmbedding": PositionalEmbedding})
L = {l.name: l for l in m.layers}
g = lambda n: [w.numpy() for w in L[n].weights]
def bi(n):
    w = [x.numpy() for x in L[n].weights]   # fwd kernel, rec, bias, bwd kernel, rec, bias
    return {"f": tuple(w[0:3]), "b": tuple(w[3:6])}
def mha_(n):
    w = g(n)  # q_k,q_b,k_k,k_b,v_k,v_b,o_k,o_b
    return dict(zip(["q_k","q_b","k_k","k_b","v_k","v_b","o_k","o_b"], w))
def ln(n): w = g(n); return (w[0], w[1])
def dn(n): w = g(n); return (w[0], w[1])
print([ (l.name, [w.shape for w in l.weights]) for l in m.layers if l.weights])
W = {"char_emb": g("embedding")[0], "word_emb": g("embedding_1")[0], "pos_emb": g("positional_embedding")[0] if False else None,
     "bi1": bi("bidirectional"), "bi2": bi("bidirectional_1"),
     "blk1": {"mha": mha_("multi_head_attention"), "ln1": ln("layer_normalization"), "d1": dn("dense"), "d2": dn("dense_1"), "ln2": ln("layer_normalization_1")},
     "blk2": {"mha": mha_("multi_head_attention_1"), "ln1": ln("layer_normalization_2"), "d1": dn("dense_2"), "d2": dn("dense_3"), "ln2": ln("layer_normalization_3")},
     "fc": dn("dense_4"), "out": dn("phishing_prob")}
pe = L["positional_embedding"]
W["pos_emb"] = pe.emb.weights[0].numpy()[:64]
pickle.dump(W, open("weights.pkl", "wb"))
print("saved")
