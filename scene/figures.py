# Run: python scene/figures.py <folder with mai.png and march.gif, both in the old-whiff branch> assets
"""Pictures for the background's characters: red = tone (times mask), green = where the figure is."""
import sys, numpy as np
from PIL import Image, ImageFilter
src,out=sys.argv[1:]
def put(frames,p):
    w=sum(f.shape[1] for f in frames); a=np.concatenate(frames,1); Image.fromarray((a*255).round().astype('uint8')).save(p,lossless=True); print(p,(w,a.shape[0]))
def enc(im,h,line,curve,fix=None,eyes=()):
    a=np.asarray(im.convert('RGBA')).astype('f4')/255
    if fix: a=fix(a)
    m=a[...,3:]; l=a[...,:3]@np.array([.3,.59,.11],'f4'); l=np.where(m[...,0]>.5,l,1) # thin lines thick enough to fill a character
    k=np.asarray(Image.fromarray((l*255).astype('uint8')).filter(ImageFilter.MinFilter(line))).astype('f4')/255; s=curve(k)
    for x0,y0,x1,y1 in eyes: e=l[y0:y1,x0:x1]; s[y0:y1,x0:x1]=np.interp(e,[0,.12,.28,.55,.75,.92,1],[0,.02,.2,.62,.8,1,1]) # the lines here are thick already
    l=s[...,None]; x=np.concatenate([l*m,m,0*m],2)
    return np.clip(np.stack([np.asarray(Image.fromarray(x[...,i]).resize((round(x.shape[1]*h/x.shape[0]),h),Image.LANCZOS)) for i in range(3)],2),0,1)
m=Image.open(src+'/mai.png'); m=m.crop(m.getchannel('A').getbbox())
def clean(a): # the nosebleed is only noise in one colour; the dark lines (mouth, chin) stay
    H,W=a.shape[:2]; y,x=np.mgrid[0:H,0:W]; red=(a[...,0]>.6)&(a[...,1]<.55)&(a[...,2]<.5)&(y<H*.66)&(y>H*.48)&(x>W*.4)&(x<W*.62); red=np.asarray(Image.fromarray(red).convert('L').filter(ImageFilter.MaxFilter(17)))>0; red&=a[...,:3].mean(2)>.22; a=a.copy(); a[red,:3]=(.99,.93,.88); return a
put([enc(m,512,11,lambda l:np.interp(l,[0,.15,.33,.42,.6,.75,.95,1],[0,.02,.37,.48,.62,.74,1,1]),clean,[(478,660,730,852),(900,640,1112,848)])],out+'/mai-glyphs.webp')
g=Image.open(src+'/march.gif'); fr=[]
for i in range(g.n_frames): g.seek(i); fr.append(g.convert('RGBA').copy()); d=g.info.get('duration')
print('march',len(fr),'frames',d,'ms'); put([enc(f,256,3,lambda l:np.interp(l,[0,.3,.6,.82,.95,1],[0,.03,.28,.5,1,1])) for f in fr],out+'/march-glyphs.webp')
