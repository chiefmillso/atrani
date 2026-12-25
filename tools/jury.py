# jury.py <imgdir> <renderdir> <outdir> <round>: anonymised, equalised image sets, one shuffled order per judge; key kept outside the judges' folders
import sys,glob,json,random,os
from PIL import Image
I,R,O=sys.argv[1:4]; S=(640,426); crop={1:(0,330,1152,1097),3:(64,20,724,460)}
def fit(im):
    w,h=im.size; a=S[0]/S[1]
    if w/h>a: n=int(h*a); im=im.crop(((w-n)//2,0,(w-n)//2+n,h))
    else: n=int(w/a); im=im.crop((0,(h-n)//2,w,(h-n)//2+n))
    return im
key={}; ims={}
for i in (1,2,3,4,6,7,8,9):
    p=Image.open(glob.glob(f'{I}/{i}.*')[0]).convert('RGB'); p=p.crop(crop[i]) if i in crop else p
    p=fit(p); r=fit(Image.open(f'{R}/judge-{i}.png').convert('RGB'))
    if p.width<S[0]: r=r.resize(p.size,3)   # same softness as a small original
    ims[f'P{i}']=p.resize(S,3); ims[f'R{i}']=r.resize(S,3)
for j in (1,2,3):
    k=list(ims); random.Random(int(sys.argv[4])*1000+100+j).shuffle(k); d=f'{O}/set{j}'; os.makedirs(d,exist_ok=True)
    for n,x in enumerate(k,1): ims[x].save(f'{d}/{n:02d}.jpg',quality=88)
    key[f'set{j}']=k
for j in (1,2):
    d=f'{O}/pairs{j}'; os.makedirs(d,exist_ok=True); q=random.Random(int(sys.argv[4])*1000+200+j); o=[1,2,3,4,6,7,8,9]; q.shuffle(o); key[f'pairs{j}']=[]
    for n,i in enumerate(o,1):
        s=['P','R']; q.shuffle(s); im=Image.new('RGB',(S[0]*2+12,S[1]),'white'); im.paste(ims[f'{s[0]}{i}'],(0,0)); im.paste(ims[f'{s[1]}{i}'],(S[0]+12,0)); im.save(f'{d}/{n:02d}.jpg',quality=90); key[f'pairs{j}'].append([i,s])
json.dump(key,open(f'{os.path.dirname(O)}/jurykey.json','w'))
