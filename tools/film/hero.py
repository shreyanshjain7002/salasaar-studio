"""The opening shot: a crane lands container 07 on the yard, then the camera flies into 01.
python hero.py l|p all|0,20,40 [scale] [samples]        the flight, scrubbed by the scroll; starts with 07 already down
python hero.py land-l|land-p all [scale] [samples]     the landing itself, a 60 fps clip that plays on arrival"""
import sys, os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *
SEVEN=(('01',('THE','STUDIO'),'#A3121D'),('02',('OUR','SERVICES'),'#1D3F86'),('03',('OUR','WORK'),'#0F5F4C'),('04',('OUR','PROCESS'),'#C98714'),
       ('05',('OUR','CLIENTS'),'#4A2A7A'),('06',('STUDIO','HUB'),'#BF4A17'),('07',('CONNECT','WITH US'),'#861545'))
Z=2.61
WIDE=((0,0),(2.9,0),(5.8,0),(8.7,0),(1.45,Z),(4.35,Z),(7.25,Z))
TALL=((0,0),(2.75,0),(0,Z),(2.75,Z),(0,2*Z),(2.75,2*Z),(1.38,3*Z))
COUNT={'l':167,'p':103}
# The still where container 07 is down and the scroll takes over
FIRST={'l':22,'p':14}
LAND=144
def dock():
    m=bpy.data.materials.new('dock'); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; b=n['Principled BSDF']
    t=n.new('ShaderNodeTexCoord'); a=n.new('ShaderNodeTexNoise'); a.inputs['Scale'].default_value=.55; a.inputs['Detail'].default_value=6; l.new(t.outputs['Object'],a.inputs['Vector'])
    q=n.new('ShaderNodeValToRGB'); q.color_ramp.elements[0].position=.44; q.color_ramp.elements[1].position=.6; q.color_ramp.elements[0].color=(.03,)*3+(1,); q.color_ramp.elements[1].color=(.42,)*3+(1,); l.new(a.outputs[0],q.inputs[0]); l.new(q.outputs[0],b.inputs['Roughness'])
    c=n.new('ShaderNodeValToRGB'); c.color_ramp.elements[0].color=lin('#17131a'); c.color_ramp.elements[1].color=lin('#3a3236'); l.new(a.outputs[0],c.inputs[0]); l.new(c.outputs[0],b.inputs['Base Color'])
    f=n.new('ShaderNodeTexNoise'); f.inputs['Scale'].default_value=38; bp=n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.12; bp.inputs['Distance'].default_value=.02; l.new(t.outputs['Object'],f.inputs['Vector']); l.new(f.outputs[0],bp.inputs['Height']); l.new(bp.outputs[0],b.inputs['Normal'])
    mesh('dock',[(-60,-40,0),(60,-40,0),(60,90,0),(-60,90,0)],[(0,1,2,3)],m)
def build(tall):
    s=reset(); random.seed(4); dusk(s); dock()
    y=simple('#d8a02a',.55); white=simple('#fbeed6',.5,0,.35); gold=paint('#D9A02B',.35,False)
    for x in (-1.75,10.4): box((x,-8,.002),(.1,20,.004),y,bevel=0)
    spots=TALL if tall else WIDE; roots=[]; doors=None
    for (num,label,col),(x,z) in zip(SEVEN,spots):
        first=num=='01'
        r,d=container(col,(x,0,z),open_=(0,0) if first else (.0,.16),logo=first,number='01' if first else None,label=label if first else None)
        roots.append(r)
        if first: doors=d; continue
        text(num,.78,white,d[0],(.55,-.036,1.5),font='anek')
        for i,q in enumerate(label): text(q,.2,white,d[1],(-.55,-.1,1.62-i*.25),font='anek')
        mesh('lit',[(-1.1,.6,.15),(1.1,.6,.15),(1.1,.6,2.4),(-1.1,.6,2.4)],[(0,1,2,3)],simple('#fff1d6',1,0,4,'#ffc98a'),r)
    root=roots[0]
    arch_wall(W-.14,H-.1,.92,1.12,.72,.1,paint('#A3121D',.4,False),root,3.5,trim=simple('#e0a63a',.25,1))
    arch_wall(W-.14,H-.1,.8,1.08,.66,.1,paint('#C98714',.4,False),root,4.35,trim=simple('#ffd98a',.25,1))
    arch_wall(W-.14,H-.1,.68,1.04,.6,.1,paint('#F6E6C8',.5,False),root,5.15,trim=simple('#e0a63a',.25,1))
    mesh('glow',[(-1.1,5.8,.1),(1.1,5.8,.1),(1.1,5.8,2.5),(-1.1,5.8,2.5)],[(0,1,2,3)],simple('#fff1d6',1,0,9,'#ffe2b0'),root)
    for yy in (1.2,2.6): area((0,yy,2.46),(0,0,0),.25,.9,38,'#ffc27a',root)
    area((0,3.95,2.45),(0,0,0),1.6,.15,22,'#ffb060',root); area((0,4.8,2.45),(0,0,0),1.6,.15,22,'#ffd9a0',root)
    # gantry crane over the seven
    top=15.6 if tall else 11.4; x0,x1=(-2.2,5.0) if tall else (-2.3,11.1)
    for x in (x0,x1):
        for yy in (-1.6,7.6): box((x,yy,top/2),(.42,.42,top),gold,bevel=.03)
        box((x,3,.35),(.6,10.2,.5),gold,bevel=.03); box((x,3,top-.3),(.4,9.6,.5),gold,bevel=.03)
        box((x,3,top*.45),(.24,9.2,.24),gold,bevel=.02)
    for yy in (1.6,4.4): box(((x0+x1)/2,yy,top),(x1-x0+3,.5,.85),gold,bevel=.03)
    for k in range(7): sphere((x0+(x1-x0)*k/6,1.3,top-.55),.09,simple('#ffe2ae',1,0,30),seg=12)
    hx=spots[6][0]; box((hx,3,top+.1),(2.6,3.4,.8),simple('#1b1416',.5),bevel=.04)
    # the spreader and its cables hang from an empty that follows container 07, then lifts away
    sp=link(bpy.data.objects.new('spreader',None)); sp.location=(hx,0,0); steel=simple('#2a1d1a',.5)
    for x in (-1,1): box((x,D/2,H+.2),(.18,D-.1,.22),gold,sp)
    for yy in (.25,D/2,D-.25): box((0,yy,H+.2),(2.2,.22,.2),gold,sp)
    for x in (-.8,.8):
        for yy in (1.5,D-1.5): cyl((x,yy,H+.3),(x,yy,H+15),.026,steel,sp)
    # the rest of the harbour
    cols=['#0F5F4C','#1D3F86','#BF4A17','#C98714','#861545','#4A2A7A']; put=fleet(cols); i=0
    for lev in range(3):
        for k,(x,yy) in enumerate(((-5.6,1.6),(-8.3,2.6),(-5.9,9.4),(-11.2,6))):
            if (lev==2 and k!=1) or (lev==1 and k==0): continue
            i+=1; put(cols[(i*3+lev*2)%6],(x+random.uniform(-.06,.06),yy+random.uniform(-.1,.1),lev*Z))
    for x,yy,h in ((14.6,2.2,2),(17.4,3.4,3),(14.8,10,3),(8.2,15,2),(2.6,15.4,2),(-1.2,14.4,1),(-3.6,15,2)):
        for lev in range(h): i+=1; put(cols[(i*2+1)%6],(x,yy+random.uniform(-.1,.1),lev*Z))
    k=simple('#140a12',.9)
    for cx,cy,h in ((-15,55,20),(5,62,24),(26,58,21)):
        for dx in (-3,3): box((cx+dx,cy,h*.5),(.7,.7,h),k,bevel=0)
        box((cx-3,cy,h),(26,1,1.1),k,bevel=0); box((cx,cy,h*.55),(6,.6,.7),k,bevel=0); box((cx+2.5,cy,h+3.4),(.6,.6,7),k,bevel=0)
        cyl((cx+2.5,cy,h+7),(cx-14,cy,h+.5),.13,k); cyl((cx+2.5,cy,h+7),(cx+9,cy,h+.5),.13,k)
        sphere((cx+2.5,cy,h+7.2),.35,simple('#ff3020',1,0,30),seg=12)
        for dx in (-14,-8,-2,6): sphere((cx+dx,cy-.6,h-.9),.24,simple('#ffd08a',1,0,40),seg=12)
    mid=2.7 if tall else 4.2
    area((mid-9,-13,10),(math.radians(56),0,math.radians(-34)),8,8,2700,'#a9b4ff')
    area((mid+7,-11,8),(math.radians(56),0,math.radians(34)),3,3,3600,'#ffc07c')
    area((0,20,10),(math.radians(-62),0,0),18,3,1800,'#ff7a3a')
    return s,doors,roots[6],sp
def poser(parts,tall):
    s,doors,seven,sp=parts; rest=seven.location.z
    P,Q,ln=((-3.2,-19.5,2.2),(1.25,1,5.6),31) if tall else ((-3.6,-12.2,1.6),(2.75,1,3.15),24.5)
    def pose(t,fall=None):
        o=.03+sm(.36,.64,t)*1.95; doors[0].rotation_euler=(0,0,-o*1.02); doors[1].rotation_euler=(0,0,o)
        drop=(1-min(1,t/.13))**2.2*4.6 if fall is None else fall; seven.location.z=rest+drop; sp.location.z=rest+drop+sm(.16,.4,t)*7
        a=sm(.1,.52,t); z=max(0,(t-.08)/.92)**1.32
        y=P[1]+(4.95-P[1])*z; x=P[0]*(1-a); cz=P[2]+(1.4-P[2])*sm(.1,.6,t)
        tx=Q[0]*(1-a); tz=Q[2]+(1.42-Q[2])*sm(.1,.56,t)
        camera((x,y,cz),(tx,max(1,y+3),tz),ln+((28 if tall else 27)-ln)*sm(.3,1,t))
    return pose
def fall(u):
    """metres above its place: sinks at a steady pace, then settles softly"""
    return 4.6*(1-sm(-.35,1,u))/(1-sm(-.35,1,0))
if __name__=='__main__':
    mode=sys.argv[1]; k=mode[-1]; tall=k=='p'; n=COUNT[k]; scale=float(sys.argv[3]) if len(sys.argv)>3 else 1; samples=int(sys.argv[4]) if len(sys.argv)>4 else 28
    parts=build(tall); s=parts[0]; s.render.resolution_percentage=int(scale*100); size=(684,1216) if tall else (1440,810); pose=poser(parts,tall); small='t' if scale<1 else ''
    if mode.startswith('land'):
        # The camera stands still, so only the strip the crane works in is drawn again; pack.py lays it over the last frame
        first=FIRST[k]/(n-1); last=LAND-1
        frames(f'land{k}{small}_',[last],LAND,size,samples,s,lambda u:pose(first,0))
        r=s.render; r.use_border=True; r.border_min_x,r.border_max_x=(.2,.86) if tall else (.45,.82); r.border_min_y,r.border_max_y=0,1; s.render.use_persistent_data=True
        frames(f'land{k}{small}_',[i for i in arg_frames(sys.argv[2],LAND) if i<last],LAND,size,samples,s,lambda u:pose(first,fall(u)))
    else: frames(k+small,[i for i in arg_frames(sys.argv[2],n) if i>=FIRST[k]],n,size,samples,s,pose)
