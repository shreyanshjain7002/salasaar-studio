import sys, os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *
def lathe(pts,mat,loc,parent,n=56):
    v=[];f=[];k=len(pts)
    for i in range(n):
        a=2*math.pi*i/n; v+=[(r*math.cos(a),r*math.sin(a),z) for r,z in pts]
    for i in range(n):
        for j in range(k-1): a=i*k+j;b=((i+1)%n)*k+j; f.append((a,b,b+1,a+1))
    o=mesh('lathe',v,f,mat,parent,smooth=True); o.location=loc; return o
def world(st=.55):
    w=bpy.data.worlds.new('w'); bpy.context.scene.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=lin('#ffe9cf'); w.node_tree.nodes['Background'].inputs[1].default_value=st
gold=lambda:simple('#e2a63a',.22,1); ivory=lambda:simple('#f7ead2',.4); blk=lambda:simple('#141012',.35); red=lambda:paint('#A3121D',.3,False)
def props(k,r):
    z=.14
    if k==1:
        c=(.05,1.25,1.42)
        for a in (90,210,330):
            t=math.radians(a+20); cyl((c[0],c[1],1.2),(c[0]+.55*math.cos(t),c[1]+.55*math.sin(t),z),.026,gold(),r); sphere((c[0]+.55*math.cos(t),c[1]+.55*math.sin(t),z+.02),.035,blk(),r,16)
        cyl((c[0],c[1],1.08),(c[0],c[1],1.26),.06,blk(),r)
        g=link(bpy.data.objects.new('cam',None),r); g.location=c; g.rotation_euler=(0,0,math.radians(-24))
        box((0,.05,.08),(.34,.6,.36),blk(),g,.03); box((0,-.36,.08),(.42,.16,.3),blk(),g,.02)
        cyl((0,-.25,.08),(0,-.62,.08),.13,simple('#26211f',.3),g,40); cyl((0,-.6,.08),(0,-.7,.08),.15,gold(),g,40); cyl((0,-.69,.08),(0,-.705,.08),.125,simple('#1b2a55',.05),g,40)
        for y in (-.12,.2): cyl((-.05,y,.42),(.05,y,.42),.17,red(),g,40); cyl((-.056,y,.42),(.056,y,.42),.05,gold(),g,24)
        box((.24,.05,.18),(.03,.34,.24),simple('#ffd9a0',.3,0,1.5,'#ff9a4a'),g,.01); box((0,.05,.29),(.05,.5,.05),gold(),g)
        q=link(bpy.data.objects.new('soft',None),r); q.location=(-.72,1.5,1.72); q.rotation_euler=(math.radians(14),0,math.radians(38))
        box((0,0,0),(.62,.08,.5),blk(),q,.02); box((0,-.05,0),(.56,.02,.44),simple('#fff0d8',1,0,7,'#ffd9a8'),q,0); cyl((-.72,1.52,1.5),(-.72,1.52,z),.022,blk(),r)
        box((.72,1.75,.4),(.55,.5,.5),simple('#7d4b25',.4),r,.02); box((.72,1.72,.7),(.5,.03,.32),blk(),r,.01,(math.radians(-14),0,.2))
        for i in range(4): box((.55+i*.115,1.69-.02,.87),(.06,.02,.05),ivory(),r,.0,(0,.5,.2))
    if k==2:
        g=link(bpy.data.objects.new('w',None),r); g.location=(-.05,1.55,1.25); g.rotation_euler=(math.radians(-5),0,math.radians(-9))
        box((0,0,0),(1.72,.1,1.34),ivory(),g,.03); box((0,-.03,.58),(1.72,.1,.19),red(),g,.02)
        for i,m in enumerate((gold(),ivory(),ivory())): sphere((-.75+i*.11,-.09,.58),.035,m,g,20)
        box((.1,-.09,.58),(.95,.03,.085),ivory(),g,.02)
        box((-.36,-.07,.17),(.82,.06,.42),paint('#1D3F86',.3,False),g,.02); sphere((-.55,-.12,.24),.07,gold(),g); 
        mesh('mt',[(-.75,-.11,-.02),(-.3,-.11,-.02),(-.5,-.11,.2),(-.42,-.112,-.02),(.03,-.112,-.02),(-.18,-.112,.27)],[(0,1,2),(3,4,5)],ivory(),g)
        for i,wd in enumerate((.55,.66,.4)): box((.13+wd/2,-.06,.32-i*.13),(wd,.04,.065),blk() if i==0 else simple('#d9c5a4',.5),g,.01)
        box((.32,-.08,-.07),(.38,.08,.13),gold(),g,.03)
        for i in range(3): box((-.52+i*.52,-.06,-.39),(.45,.06,.36),(red(),paint('#C98714',.3,False),paint('#0F5F4C',.3,False))[i],g,.02)
        p=[(0,0),(0,-.44),(.1,-.35),(.17,-.5),(.245,-.465),(.175,-.32),(.31,-.31)]; v=[(x*.95,0,y*.95) for x,y in p]+[(x*.95,.07,y*.95) for x,y in p]; n=len(p)
        o=mesh('cur',v,[tuple(range(n)),tuple(range(n,2*n))[::-1]]+[(i,n+i,n+(i+1)%n,(i+1)%n) for i in range(n)],blk(),g,bevel=.012); o.location=(.42,-.36,-.08)
        box((-.05,1.6,.36),(.5,.3,.45),blk(),r,.02)
        box((-.05,1.5,.17),(1.1,.6,.05),gold(),r,.02)
    if k==3:
        for y in (.75,1.35): box((0,y,.62),(2.1,.05,.12),blk(),r,.01)
        box((0,1.05,.66),(2.08,.54,.05),simple('#2a2422',.6),r,.01)
        for x in (-.9,-.3,.3,.9):
            for y in (.8,1.3): box((x,y,.36),(.07,.07,.5),blk(),r)
        for i,x in enumerate((-.78,.0,.76)): box((x,1.05,.86),(.36,.36,.35),(paint('#C98714',.3,False),ivory(),red())[i],r,.02); box((x,1.05,.87),(.06,.37,.36),gold(),r,.003)
        b=(.62,1.95); cyl((*b,z),(*b,.42),.24,blk(),r,40); cyl((*b,.42),(*b,.62),.18,gold(),r,40)
        a=(.62,1.95,.72); e=(.42,1.85,1.72); w_=(.03,1.15,1.66); h=(.0,1.05,1.32)
        O=paint('#BF4A17',.28,False)
        cyl(a,e,.105,O,r,28,.085); cyl(e,w_,.08,O,r,28,.055); cyl(w_,h,.045,blk(),r)
        for q,rr in ((a,.17),(e,.14),(w_,.09)): sphere(q,rr,gold(),r)
        cyl((h[0],h[1],1.33),(h[0],h[1],1.26),.1,blk(),r); 
        for s in (-1,1): box((s*.12,1.05,1.14),(.03,.1,.26),gold(),r,.01)
    if k==4:
        king=[(0,0),(.36,0),(.38,.06),(.34,.12),(.3,.15),(.31,.2),(.22,.27),(.15,.45),(.115,.75),(.13,.95),(.21,1.0),(.21,1.04),(.14,1.07),(.17,1.12),(.13,1.16),(.2,1.42),(.21,1.46),(.12,1.52),(.05,1.55),(0,1.56)]
        pawn=[(0,0),(.25,0),(.265,.05),(.23,.09),(.2,.12),(.13,.22),(.085,.4),(.09,.45),(.16,.49),(.16,.52),(.08,.54)]
        for i in range(8):
            for j in range(6): box((-.96+i*.275,.45+j*.275,.17),(.27,.27,.06),(ivory() if (i+j)%2 else red()),r,.004)
        zz=.2; o=lathe(king,gold(),(.28,1.45,zz),r); box((.28,1.45,zz+1.67),(.06,.06,.24),gold(),r,.01); box((.28,1.45,zz+1.69),(.18,.06,.06),gold(),r,.01)
        for x,y,m in ((-.45,1.0,ivory()),(-.75,1.5,ivory()),(-.05,.68,blk()),(.72,.95,blk())): lathe(pawn,m,(x,y,zz),r); sphere((x,y,zz+.63),.125,m,r)
    if k==5:
        for i in range(5): h=.28+i*.27; box((-.82+i*.41,1.35,z+h/2),(.37,.75,h),(red(),paint('#C98714',.3,False),paint('#BF4A17',.3,False),ivory(),gold())[i],r,.02)
        x,zt=.82,z+.28+4*.27; cyl((x,1.35,zt),(x,1.35,zt+.72),.018,ivory(),r)
        N=18; v=[];
        for i in range(N+1):
            t=i/N; y=1.35-.06*math.sin(t*7)*t; v+=[(x-t*.52,y,zt+.7-t*.02),(x-t*.52,y,zt+.38-t*.02)]
        o=mesh('flag',v,[(2*i,2*i+1,2*i+3,2*i+2) for i in range(N)],red(),r,smooth=True)
        for i,(sx,rr) in enumerate(((-.82,.1),(-.41,.12))): sphere((sx,1.25,z+.28+i*.27+rr),rr,(gold(),ivory())[i],r)
COL={1:'#A3121D',2:'#1D3F86',3:'#0F5F4C',4:'#4A2A7A',5:'#BF4A17'}
N_OPEN=14
def stage(size):
    s=reset(); import lib; lib._m.clear(); world(.45); s.render.film_transparent=True; s.render.image_settings.color_mode='RGBA'
    pl=mesh('g',[(-20,-20,0),(20,-20,0),(20,20,0),(-20,20,0)],[(0,1,2,3)],simple('#888888',.8)); pl.is_shadow_catcher=True
    return s,pl
def service(k,fr,scale,sp):
    """a container that swings open and turns towards the reader"""
    s,_=stage(None); r,d=container(COL[k],d=3.0,floor=True,logo=True); props(k,r)
    area((0,.9,2.46),(0,0,0),1.7,.5,75,'#ffd9a6',r); area((0,-1.6,2.6),(math.radians(48),0,0),1.8,.6,60,'#ffe6c8')
    area((-5,-6,6),(math.radians(50),0,math.radians(-40)),4,4,480,'#ffe9d0'); area((6,-3,4),(math.radians(60),0,math.radians(62)),2,3,190,'#ffc9a0')
    def pose(t):
        e=1-(1-t)**2; d[0].rotation_euler=(0,0,-math.radians(152)*sm(.05,.95,t)); d[1].rotation_euler=(0,0,math.radians(118)*sm(0,.85,t))
        a=math.radians(-34+19.5*e); q=8.25; camera((.03+q*math.sin(a),.7-q*math.cos(a),2.6-.6*e),(.03,.7,1.2),50)
    s.render.resolution_percentage=int(scale*100); frames(f'o{k}_'+('t' if scale<1 else ''),fr,N_OPEN,(1300,1040),sp,s,pose)
N_TURN=48
def turn(fr,scale,sp):
    """the crane's container through one full turn"""
    s,pl=stage(None); pl.hide_render=True
    r,_=container('#A3121D',number='04',label=('HANDLE','WITH CARE'),logo=True); g=gold(); wh=simple('#f6e3bd',.55)
    for x in (-1,1): text('SALASAR',1.35,wh,r,(x*(W/2+.05),D/2,1.42),(math.pi/2,0,x*math.pi/2),font='rozha',ext=.004)
    for x in (-1.0,1.0): box((x,D/2,H+.32),(.16,D-.1,.2),g,r)
    for y in (.25,D-.25,D/2): box((0,y,H+.32),(2.2,.2,.18),g,r)
    for x in (-1.0,1.0):
        for y in (.12,D-.12): cyl((x,y,H-.05),(x,y,H+.25),.045,g,r)
    for x in (-.55,.55):
        for y in (1.7,D-1.7): cyl((x,y,H+.4),(x,y,H+16),.022,simple('#2a1a16',.5),r)
    piv=link(bpy.data.objects.new('piv',None)); piv.location=(0,D/2,0); r.parent=piv; r.location=(0,-D/2,0)
    area((-9,-3,6),(math.radians(58),0,math.radians(-70)),5,5,900,'#ffe0b8'); area((3,-8,5),(math.radians(55),0,math.radians(20)),3,3,420,'#ffc890')
    camera((-11,-5.2,.7),(0,D/2,2.0),42); s.camera.data.shift_y=.1667; s.camera.data.sensor_fit='HORIZONTAL'
    def pose(t): piv.rotation_euler=(0,0,-2*math.pi*t*(N_TURN-1)/N_TURN)
    s.render.resolution_percentage=int(scale*100); frames('c'+('t' if scale<1 else ''),fr,N_TURN,(1100,1100),sp,s,pose)
def flat(scale,sp):
    """two straight-on pictures: the gallery arch, and the small containers the charts are stacked from"""
    s,pl=stage(None); pl.hide_render=True
    r=link(bpy.data.objects.new('r',None))
    arch_wall(4.8,3.2,1.5,1.3,.98,.24,paint('#A3121D',.4,False),r,0,trim=simple('#e0a63a',.25,1))
    for x in (-2.02,2.02): cyl((x,-.16,.0),(x,-.16,3.2),.05,gold(),r)
    box((0,-.16,3.13),(4.8,.14,.12),gold(),r)
    area((-3,-5,4),(math.radians(55),0,math.radians(-30)),3,3,260,'#ffe0b8'); area((2,-3,.6),(math.radians(95),0,math.radians(30)),2,2,60,'#ffb060')
    c=camera((0,-10,1.6),(0,0,1.6),35); c.data.type='ORTHO'; c.data.ortho_scale=4.8; s.render.resolution_percentage=int(scale*100)
    frames('arch'+('t' if scale<1 else ''),[0],2,(1500,1000),sp,s,lambda t:None)
    for i,col in enumerate(('#A3121D','#C98714','#1D3F86','#0F5F4C','#4A2A7A','#BF4A17')):
        s,pl=stage(None); pl.hide_render=True; r,_=container(col,(0,0,0),math.pi/2); area((-6,-9,9),(math.radians(45),0,math.radians(-30)),6,6,1500,'#ffe9d0')
        c=camera((-3.03,-12,1.295),(-3.03,0,1.295),35); c.data.type='ORTHO'; c.data.ortho_scale=6.06; frames(f'box{i}'+('t' if scale<1 else ''),[0],2,(480,205),sp,s,lambda t:None)
if __name__=='__main__':
    """python svc.py open 1,2,3,4,5 all|0,7,13 [scale] [samples]  |  turn - all  |  flat - -"""
    what,which,fr=sys.argv[1:4]; scale=float(sys.argv[4]) if len(sys.argv)>4 else 1; sp=int(sys.argv[5]) if len(sys.argv)>5 else 40
    if what=='open':
        for k in which.split(','): service(int(k),arg_frames(fr,N_OPEN),scale,sp)
    if what=='turn': turn(arg_frames(fr,N_TURN),scale,sp)
    if what=='flat': flat(scale,sp)
