import math
a=6378137.0;f=1/298.257222101;e=math.sqrt(2*f-f*f);FT=0.3048006096012192
p1,p2,p0,l0=[math.radians(v) for v in(40+40/60,41+2/60,40+10/60,-74.0)]
m=lambda p:math.cos(p)/math.sqrt(1-(e*math.sin(p))**2)
t=lambda p:math.tan(math.pi/4-p/2)/((1-e*math.sin(p))/(1+e*math.sin(p)))**(e/2)
n=(math.log(m(p1))-math.log(m(p2)))/(math.log(t(p1))-math.log(t(p2)));F=m(p1)/(n*t(p1)**n);r0=a*F*t(p0)**n
def fwd(lo,la): # -> state plane feet
    r=a*F*t(math.radians(la))**n;th=n*(math.radians(lo)-l0);return((300000+r*math.sin(th))/FT,(r0-r*math.cos(th))/FT)
