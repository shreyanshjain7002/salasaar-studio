"""The client fleet: a cargo ship at dusk with every brand on its own container.
python ship.py l|p all|0,20,40 [scale] [samples]"""
import sys, os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *
CLIENTS=('Kalyan Medicare','Gupta Industries','Diya Enterprises','Argha Designers','Shree Duggar',"Osiya by Bafna's",'Rajgharana','Salasar Wedding Decor','Nakhrali Restaurant','15 AD')
COLS=('#A3121D','#1D3F86','#0F5F4C','#C98714','#4A2A7A','#BF4A17','#861545','#1D3F86','#A3121D','#0F5F4C')
COUNT={'l':56,'p':36}
DECK=5.2; BAY=6.5; START=15
def hull():
    L=72; st=26; v=[]; rows=7
    for i in range(st+1):
        t=i/st; y=t*L; b=7.4*(1-max(0,(t-.68)/.32)**2.1)*(.86+.14*min(1,t/.08)); rise=max(0,(t-.72)/.28)**2*3.4; keel=max(0,(t-.8)/.2)**2
        for j in range(rows):
            u=j/(rows-1); z=-2+(DECK+2+rise)*u; w=b*(.72+.28*u**.5)*(1-.55*keel*(1-u)); yy=y-(1-u)*keel*5
            v.append((w,yy,z))
    n=(st+1)*rows; v+=[(-x,y,z) for x,y,z in v]; f=[]
    for i in range(st):
        for j in range(rows-1):
            a=i*rows+j; f.append((a,a+rows,a+rows+1,a+1)); a+=n; f.append((a,a+1,a+rows+1,a+rows))
        a=i*rows+rows-1; f.append((a,a+rows,a+rows+n,a+n))
    f.append(tuple(range(rows))+tuple(range(n+rows-1,n-1,-1)))
    return mesh('hull',v,f,paint('#7D0E18',.35),smooth=False)
def sea():
    me=bpy.data.meshes.new('sea'); o=link(bpy.data.objects.new('sea',me)); m=o.modifiers.new('o','OCEAN')
    m.geometry_mode='GENERATE'; m.repeat_x=m.repeat_y=5; m.resolution=11; m.viewport_resolution=11; m.spatial_size=60; m.wave_scale=.55; m.choppiness=1.1; m.wind_velocity=9; m.random_seed=3
    o.location=(-150,-120,0)
    mt=bpy.data.materials.new('sea'); mt.use_nodes=True; b=mt.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=lin('#0b1833'); b.inputs['Roughness'].default_value=.09; b.inputs['IOR'].default_value=1.33
    me.materials.append(mt); 
    bpy.context.view_layer.update(); return m
def build():
    s=reset(); random.seed(9); dusk(s,1.7); hull(); wave=sea()
    wh=simple('#fbeed6',.5,0,.25); ivory=paint('#EFE3CC',.4,False); gold=paint('#D9A02B',.35,False); lit=simple('#ffd99a',1,0,7)
    text('SALASAR',4.1,wh,None,(-7.62,33,2.75),(math.pi/2,0,-math.pi/2),ext=.01)
    for z in (DECK+.02,): box((0,30,z),(14.2,58,.1),simple('#4b1a17',.6),bevel=0)
    for x in (-7.1,7.1):
        for zz in (.5,1.0): cyl((x,1,DECK+zz),(x,50,DECK+zz),.035,wh)
        for k in range(25): cyl((x,1+k*2,DECK),(x,1+k*2,DECK+1),.03,wh)
    # the bridge
    box((0,6.4,DECK+4.4),(12.5,7,8.8),ivory,bevel=.12); box((0,6.6,DECK+10),(15.6,5,2.4),ivory,bevel=.12); box((0,5.4,DECK+13),(3.2,3.2,4),paint('#A3121D',.35,False),bevel=.12); box((0,5.4,DECK+13.4),(3.26,3.26,.7),gold,bevel=.02)
    box((0,6.6,DECK+10.25),(15.7,5.1,1.0),simple('#1b1416',.15),bevel=0)
    for lev in range(3):
        for k in range(6): box((-6.27,4+k*.95,DECK+1.7+lev*2.6),(.06,.5,.75),lit,bevel=0)
        for k in range(8): box((-4.9+k*1.4,9.93,DECK+1.7+lev*2.6),(.75,.06,.75),lit,bevel=0)
    cyl((0,8.2,DECK+11),(0,8.2,DECK+18),.1,wh); sphere((0,8.2,DECK+18),.22,simple('#ff3020',1,0,30),seg=12)
    # cargo. Names face the water on the near side, two high, five bays long
    cols=['#A3121D','#1D3F86','#0F5F4C','#C98714','#4A2A7A','#BF4A17','#861545']; put=fleet(cols)
    for k,(name,col) in enumerate(zip(CLIENTS,COLS)):
        bay,lev=k%5,1-k//5; y=START+(4-bay)*BAY; r=put(col,(-5.35,y,DECK+.05+lev*2.61))
        fit(text(name,1.0,wh,r,(-W/2-.03,D/2,1.3),(math.pi/2,0,-math.pi/2),ext=.004),D-.7)
    n=0
    for bay in range(5):
        for c,x in enumerate((-2.7,-.1,2.5,5.1)):
            for lev in range((3,2,3,2)[(c+bay)%4]): n+=1; put(cols[(n*3+bay)%7],(x,START+bay*BAY,DECK+.05+lev*2.61))
    for bay in range(6): area((-6.9,START-1+bay*BAY,DECK+8.5),(0,math.radians(-28),0),.6,3,190,'#ffc27a')
    area((-34,40,20),(math.radians(62),0,math.radians(-100)),16,16,9000,'#9aa6ff'); area((-26,8,9),(math.radians(80),0,math.radians(-72)),8,5,3800,'#ffb469')
    area((30,60,14),(math.radians(70),0,math.radians(130)),12,8,7000,'#ff7a3a')
    k=simple('#140a12',.9) # far shore
    for x in range(-150,190,17): h=2+((x*37)%23)/6; box((x,235,h/2),(15,4,h),k,bevel=0)
    for x in range(-150,190,9): sphere((x,231,1.2+((x*13)%7)/4),.4,simple('#ffd08a',1,0,25),seg=8)
    return s,wave
def poser(parts,tall):
    s,wave=parts
    # position, target, lens at points along the shot
    K=((0,(-62,84,8.5),(-1,38,6.5),32),(.2,(-38,62,5.6),(-3,37,6.4),29),(.42,(-19.5,41,6.6),(-5,37.5,7.6),27),(.78,(-19.5,20.5,7.4),(-5,22,7.7),27),(1,(-27,-10,20),(-1,34,5),29))
    if tall: K=((0,(-60,104,9),(-2,42,8),30),(.2,(-31,64,5.6),(-3,39,7),27),(.42,(-19.5,41,6.8),(-5,39,7.6),22),(.78,(-19.5,20.5,7.4),(-5,21,7.7),22),(1,(-24,-16,24),(-1,34,6),26))
    def spline(get,t):
        i=max(0,min(len(K)-2,sum(t>=k[0] for k in K)-1)); a,b=K[i],K[i+1]; h=b[0]-a[0]; u=(t-a[0])/h
        def slope(j):
            if j in (0,len(K)-1): return 0
            return (get(K[j+1])-get(K[j-1]))/(K[j+1][0]-K[j-1][0])
        return (2*u**3-3*u*u+1)*get(a)+(u**3-2*u*u+u)*h*slope(i)+(3*u*u-2*u**3)*get(b)+(u**3-u*u)*h*slope(i+1)
    def pose(t):
        wave.time=1+t*3.2
        camera(*[tuple(spline(lambda k,p=p,c=c:k[p][c],t) for c in range(3)) for p in (1,2)],spline(lambda k:k[3],t))
    return pose
if __name__=='__main__':
    mode=sys.argv[1]; tall=mode=='p'; n=COUNT[mode]; scale=float(sys.argv[3]) if len(sys.argv)>3 else 1
    parts=build(); s=parts[0]; s.render.resolution_percentage=int(scale*100)
    frames('s'+mode+('t' if scale<1 else ''),arg_frames(sys.argv[2],n),n,(684,1216) if tall else (1440,810),int(sys.argv[4]) if len(sys.argv)>4 else 28,s,poser(parts,tall))
