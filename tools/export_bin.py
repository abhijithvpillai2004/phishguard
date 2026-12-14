import pickle, json, numpy as np
W=pickle.load(open('weights.pkl','rb'))
arrs=[];man={}
def add(name,a):
    a=np.ascontiguousarray(a,dtype=np.float32); man[name]={"shape":list(a.shape),"offset":sum(x.size for x in arrs)}; arrs.append(a.ravel())
add("char_emb",W["char_emb"]);add("word_emb",W["word_emb"]);add("pos_emb",W["pos_emb"])
for l in("bi1","bi2"):
    for d in("f","b"):
        for n,a in zip(("W","U","b"),W[l][d]): add(f"{l}.{d}.{n}",a)
for bk in("blk1","blk2"):
    P=W[bk]
    for k,v in P["mha"].items(): add(f"{bk}.mha.{k}",v)
    for k in("ln1","ln2","d1","d2"):
        for n,a in zip(("0","1"),P[k]): add(f"{bk}.{k}.{n}",a)
for k in("fc","out"):
    for n,a in zip(("0","1"),W[k]): add(f"{k}.{n}",a)
allw=np.concatenate(arrs); allw.tofile('/home/claude/app_src/ml/weights.bin')
json.dump(man,open('/home/claude/app_src/ml/weights.json','w'))
print(allw.size*4/1e6,"MB",len(man))
