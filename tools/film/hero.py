import sys, os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *
import os
def sm(a,b,t): t=max(0,min(1,(t-a)/(b-a))); return t*t*(3-2*t)
def mix(a,b,t): return tuple(p+(q-p)*t for p,q in zip(a,b))
def build():
    s=reset(); random.seed(4)
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; n=w.node_tree.nodes; l=w.node_tree.links
    tc=n.new('ShaderNodeTexCoord'); sp=n.new('ShaderNodeSeparateXYZ'); r=n.new('ShaderNodeValToRGB'); l.new(tc.outputs['Generated'],sp.inputs[0]); l.new(sp.outputs[2],r.inputs[0]); l.new(r.outputs[0],n['Background'].inputs[0])
    e=r.color_ramp.elements; e[0].position=0; e[0].color=lin('#ff9a3d'); e[1].position=1; e[1].color=lin('#070818')
    for p,c in ((.05,'#f2602c'),(.12,'#b02a3a'),(.24,'#54204f'),(.45,'#1a1638')): e.new(p).color=lin(c)
    n['Background'].inputs[1].default_value=1.5
    # wet dock
    m=bpy.data.materials.new('dock'); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; b=n['Principled BSDF']
    t=n.new('ShaderNodeTexCoord'); a=n.new('ShaderNodeTexNoise'); a.inputs['Scale'].default_value=.55; a.inputs['Detail'].default_value=6; l.new(t.outputs['Object'],a.inputs['Vector'])
    q=n.new('ShaderNodeValToRGB'); q.color_ramp.elements[0].position=.44; q.color_ramp.elements[1].position=.6; q.color_ramp.elements[0].color=(.03,)*3+(1,); q.color_ramp.elements[1].color=(.42,)*3+(1,); l.new(a.outputs[0],q.inputs[0]); l.new(q.outputs[0],b.inputs['Roughness'])
    c=n.new('ShaderNodeValToRGB'); c.color_ramp.elements[0].color=lin('#17131a'); c.color_ramp.elements[1].color=lin('#3a3236'); l.new(a.outputs[0],c.inputs[0]); l.new(c.outputs[0],b.inputs['Base Color'])
    f=n.new('ShaderNodeTexNoise'); f.inputs['Scale'].default_value=38; bp=n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.12; bp.inputs['Distance'].default_value=.02; l.new(t.outputs['Object'],f.inputs['Vector']); l.new(f.outputs[0],bp.inputs['Height']); l.new(bp.outputs[0],b.inputs['Normal'])
    mesh('dock',[(-60,-30,0),(60,-30,0),(60,90,0),(-60,90,0)],[(0,1,2,3)],m)
    y=simple('#d8a02a',.55)
    for x in (-1.75,1.75): box((x,-6,.002),(.1,16,.004),y,bevel=0)
    root,doors=container('#A3121D',logo=True,number='01',label=('STEP','INSIDE'))
    # the arches inside
    arch_wall(W-.14,H-.1,.92,1.12,.72,.1,paint('#A3121D',.4,False),root,3.5,trim=simple('#e0a63a',.25,1))
    arch_wall(W-.14,H-.1,.8,1.08,.66,.1,paint('#C98714',.4,False),root,4.35,trim=simple('#ffd98a',.25,1))
    arch_wall(W-.14,H-.1,.68,1.04,.6,.1,paint('#F6E6C8',.5,False),root,5.15,trim=simple('#e0a63a',.25,1))
    mesh('glow',[(-1.1,5.8,.1),(1.1,5.8,.1),(1.1,5.8,2.5),(-1.1,5.8,2.5)],[(0,1,2,3)],simple('#fff1d6',1,0,9,'#ffe2b0'),root)
    for yy in (1.2,2.6): area((0,yy,2.46),(0,0,0),.25,.9,38,'#ffc27a',root)
    area((0,3.95,2.45),(0,0,0),1.6,.15,22,'#ffb060',root); area((0,4.8,2.45),(0,0,0),1.6,.15,22,'#ffd9a0',root)
    # yard: stacks each side and behind
    cols=['#0F5F4C','#1D3F86','#BF4A17','#C98714','#861545','#4A2A7A','#A3121D']
    masters={}
    for cc in cols:
        rt,_=container(cc,(0,0,-50),detail=True,floor=False); masters[cc]=[rt]+list(rt.children_recursive)
    def inst(cc,loc,rot=0):
        mp={}
        for o in masters[cc]:
            k=o.copy(); mp[o]=k; bpy.context.scene.collection.objects.link(k)
        for o,k in mp.items():
            if o.parent in mp: k.parent=mp[o.parent]
        mp[masters[cc][0]].location=loc; mp[masters[cc][0]].rotation_euler=(0,0,rot)
    i=0
    for side in (-1,1):
        for lev in range(3):
            for k,(x,yy) in enumerate(((side*4.6,1.2),(side*7.25,2.4),(side*4.75,8.1),(side*10.2,5.5))):
                if lev==2 and (k!=1 or side>0): continue
                if lev==1 and k==0: continue
                i+=1; inst(cols[(i*3+lev*2+(side>0))%6],(x+random.uniform(-.06,.06),yy+random.uniform(-.1,.1),lev*2.6))
    for x in (-2.5,.1,2.7):
        for lev in range(2 if x!=.1 else 1): i+=1; inst(cols[(i*2+1)%6],(x,13+random.uniform(-.1,.1),lev*2.6))
    # quay cranes against the sky
    k=simple('#140a12',.9)
    for cx,cy,h in ((-15,55,20),(5,62,24),(24,58,21)):
        for dx in (-3,3): box((cx+dx,cy,h*.5),(.7,.7,h),k,bevel=0)
        box((cx-3,cy,h),(26,1,1.1),k,bevel=0); box((cx,cy,h*.55),(6,.6,.7),k,bevel=0); box((cx+2.5,cy,h+3.4),(.6,.6,7),k,bevel=0)
        cyl((cx+2.5,cy,h+7),(cx-14,cy,h+.5),.13,k); cyl((cx+2.5,cy,h+7),(cx+9,cy,h+.5),.13,k)
        sphere((cx+2.5,cy,h+7.2),.35,simple('#ff3020',1,0,30),seg=12)
        for dx in (-14,-8,-2,6): sphere((cx+dx,cy-.6,h-.9),.24,simple('#ffd08a',1,0,40),seg=12)
    # key lights: cool sky fill from front left, warm lamp from right
    area((-7,-9,8),(math.radians(50),0,math.radians(-38)),7,7,900,'#8fa0ff')
    area((6.5,-7.5,6),(math.radians(52),0,math.radians(42)),1.6,1.6,900,'#ffb469')
    area((0,18,9),(math.radians(-62),0,0),14,3,1500,'#ff7a3a')
    return s,doors
def pose(s,doors,t,portrait):
    o=.16+sm(.04,.52,t)*1.82
    doors[0].rotation_euler=(0,0,-o*1.02); doors[1].rotation_euler=(0,0,o)
    a=sm(0,.5,t); z=max(0,min(1,(t-.12)/.88)); z=z**1.75
    if portrait: p0,q0,ln=(1.5,-9.4,1.35),(.05,1,.42),40
    else: p0,q0,ln=(-3.1,-8.2,1.0),(-1.5,1,1.95),30
    y=p0[1]+(4.95-p0[1])*z; cx=p0[0]*(1-a)*(1-z); cz=p0[2]+(1.4-p0[2])*sm(0,.8,t)
    tx=q0[0]*(1-a); tz=q0[2]+(1.42-q0[2])*sm(0,.62,t)
    camera((cx,y,cz),(tx,max(1,y+3),tz) if y>-2 else (tx,1,tz),ln-(12 if portrait else 4)*sm(.3,1,t))
if __name__=='__main__':
    mode=sys.argv[1]; fr=[int(x) for x in sys.argv[2].split(',')] if ',' in sys.argv[2] or sys.argv[2].isdigit() else list(range(*map(int,sys.argv[2].split(':'))))
    N=int(sys.argv[3]); scale=float(sys.argv[4]) if len(sys.argv)>4 else 1; sp=int(sys.argv[5]) if len(sys.argv)>5 else 64
    s,doors=build(); s.cycles.samples=sp
    s.render.resolution_x,s.render.resolution_y=(684,1216) if mode=='p' else (1440,810); s.render.resolution_percentage=int(scale*100)
    import time
    if '--order' in sys.argv: fr=sorted(fr,key=lambda i:(i%4!=0,i%2!=0,i))
    for i in fr:
        f=R+f'out/{mode}{"t" if scale<1 else ""}{i:03d}.png'
        if scale==1 and os.path.exists(f): continue
        t0=time.time(); pose(s,doors,i/(N-1),mode=='p'); s.render.filepath=f; bpy.ops.render.render(write_still=True); print('T',i,round(time.time()-t0,1),flush=True)
