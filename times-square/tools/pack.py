import base64,io,json,numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
out=[]
def b(a,q):
    f=io.BytesIO();Image.fromarray(np.clip(a,0,255).astype('uint8')).save(f,'JPEG',quality=q,subsampling=0);return 'data:image/jpeg;base64,'+base64.b64encode(f.getvalue()).decode()
for t in ('asphalt_02','asphalt_04','brick_wall_09','concrete_wall_006'):
    d=np.asarray(Image.open(f'd_{t}.jpg').convert('RGB')).astype(float)/255;d=d**2.2
    # keep the scan's detail, drop its overall colour and large blotches so each building can have its own tint
    m=np.stack([gaussian_filter(d[...,i],160,mode='wrap') for i in range(3)],-1);r=d/m.clip(.01);r=(r*.5).clip(0,1)**(1/2.2)
    n=np.asarray(Image.open(f'nor_gl_{t}.jpg').convert('RGB')).astype(float);g=np.asarray(Image.open(f'rough_{t}.jpg').convert('L')).astype(float);n[...,2]=g
    out+=[b(r*255,84),b(n,84)]
open('../materials.js','w').write('window.MATS='+json.dumps(out));print([len(x)>>10 for x in out])
