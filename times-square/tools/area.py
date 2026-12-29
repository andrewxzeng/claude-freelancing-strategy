import struct,zipfile,io
from rz import R
from proj import fwd
z=zipfile.ZipFile(io.BufferedReader(R('https://s-media.nyc.gov/agencies/oti/DA_WISE_GML.zip'),1<<20))
s=z.read('DeliveryArea.shp');dbf=z.read('DeliveryArea.dbf');h,l=struct.unpack('<HH',dbf[8:12]);recs=[dbf[h+i*l:h+(i+1)*l] for i in range(struct.unpack('<I',dbf[4:8])[0])]
x,y=fwd(-73.9855,40.758);print('TSQ ft',x,y);o=100;i=0
while o<len(s):
    L=struct.unpack('>I',s[o+4:o+8])[0]*2;b=s[o+8:o+8+L];np,nn=struct.unpack('<II',b[36:44]);parts=struct.unpack(f'<{np}I',b[44:44+4*np]);P=[struct.unpack('<2d',b[44+4*np+16*k:60+4*np+16*k]) for k in range(nn)]
    c=False
    for k in range(nn-1):
        (x1,y1),(x2,y2)=P[k],P[k+1]
        if (y1>y)!=(y2>y) and x<(x2-x1)*(y-y1)/(y2-y1)+x1:c=not c
    print(recs[i].decode().strip(),'<<<' if c else '',[round(v) for v in struct.unpack('<4d',b[4:36])]);i+=1;o+=8+L
