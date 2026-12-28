"""The closed doors every section opens through, straight on, one picture per colour. python gate.py [scale] [samples]
Also writes hotspots.ts: the outline of each numbered container along the opening film, so it stays clickable as the camera moves."""
import sys, os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *
import lib, hero, svc
from bpy_extras.object_utils import world_to_camera_view as project
def gates(scale,sp):
    for num,_,col in hero.SEVEN[1:]:
        s,pl=svc.stage(None); pl.hide_render=True; s.render.film_transparent=False
        r,_d=container(col); area((-4.5,-4,5),(math.radians(48),0,math.radians(-46)),2,2,520,'#ffe3bd'); area((3,-5,.4),(math.radians(92),0,math.radians(32)),2,2,90,'#ff9a5a')
        c=camera((0,-10,1.295),(0,0,1.295),35); c.data.type='ORTHO'; c.data.ortho_scale=2.22; s.render.resolution_percentage=int(scale*100)
        frames(f'gate{num}'+('t' if scale<1 else '')+'_',[0],2,(1800,1900),sp,s,lambda t:None)
STEP,STOP=.03,.42
def hotspots():
    out=[]
    for tall in (False,True):
        k='p' if tall else 'l'; first=hero.FIRST[k]/(hero.COUNT[k]-1); w,h=(684,1216) if tall else (1440,810)
        parts=hero.build(tall); s=parts[0]; s.render.resolution_x,s.render.resolution_y=w,h; pose=hero.poser(parts,tall); spots=[[] for _ in hero.SEVEN]
        for q in range(round(STOP/STEP)+1):
            pose(first+q*STEP*(1-first),0); bpy.context.view_layer.update()
            for i,(x,z) in enumerate(hero.TALL if tall else hero.WIDE):
                # the front, and the long left side of the containers that have nothing standing beside it
                side=[(-1,D,0),(-1,D,1)] if i in ((0,2,4,6) if tall else (0,4)) else []
                pts=[project(s,s.camera,Vector((x+a*W/2,y,z+b*H))) for a,y,b in side+[(-1,0,1),(1,0,1),(1,0,0),(-1,0,0)]]
                spots[i].append([round(v) for c in pts for v in (c.x*w,(1-c.y)*h)])
        rows=',\n'.join('    ['+', '.join('['+', '.join(map(str,f))+']' for f in one)+']' for one in spots)
        out.append(f"export const YARD_{'TALL' if tall else 'WIDE'}: Yard = {{\n  width: {w},\n  height: {h},\n  spots: [\n{rows},\n  ],\n}};\n")
    open(R+'out/hotspots.ts','w').write(f"""/** Written by tools/film/gate.py: each container's outline (x, y, x, y, ...) at every STEP of the opening film. */
export interface Yard {{
  width: number;
  height: number;
  spots: number[][][];
}}
export const STEP = {STEP};

"""+'\n'.join(out))
if __name__=='__main__':
    hotspots()
    if sys.argv[1:]!=['spots']: gates(float(sys.argv[1]) if len(sys.argv)>1 else 1,int(sys.argv[2]) if len(sys.argv)>2 else 48)
