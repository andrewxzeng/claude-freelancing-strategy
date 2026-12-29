import urllib.request,zipfile,io,sys,ssl
class R(io.RawIOBase):
    def __init__(s,u):
        s.u=u;s.p=0;r=urllib.request.urlopen(urllib.request.Request(u,method='HEAD'));s.n=int(r.headers['Content-Length'])
    def seekable(s):return True
    def readable(s):return True
    def tell(s):return s.p
    def seek(s,o,w=0):s.p=o if w==0 else s.p+o if w==1 else s.n+o;return s.p
    def read(s,k=-1):
        if k<0:k=s.n-s.p
        if k==0 or s.p>=s.n:return b''
        r=urllib.request.urlopen(urllib.request.Request(s.u,headers={'Range':f'bytes={s.p}-{min(s.n,s.p+k)-1}'})).read();s.p+=len(r);return r
    def readinto(s,b):d=s.read(len(b));b[:len(d)]=d;return len(d)
if __name__=='__main__':
    f=R(sys.argv[1]);print(f.n);z=zipfile.ZipFile(io.BufferedReader(f,1<<20))
    for i in z.infolist():print(i.filename,i.compress_size,i.file_size)
