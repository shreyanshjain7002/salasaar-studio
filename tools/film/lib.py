import bpy, math, random
from mathutils import Vector,Matrix
import os
R=os.path.dirname(os.path.abspath(__file__))+'/'
W,H,D=2.44,2.59,6.06
def lin(h):
    h=h.lstrip('#'); f=lambda c:(c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4)
    return tuple(f(int(h[i:i+2],16)/255) for i in (0,2,4))+(1,)
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); _m.clear()
    s=bpy.context.scene; s.render.engine='CYCLES'; c=s.cycles
    # Metal or CUDA when the machine has it, otherwise the processor
    c.device='CPU'; prefs=bpy.context.preferences.addons['cycles'].preferences
    for kind in ('METAL','OPTIX','CUDA'):
        try: prefs.compute_device_type=kind
        except TypeError: continue
        prefs.get_devices()
        for x in prefs.devices: x.use=x.type==kind
        if any(x.use for x in prefs.devices): c.device='GPU'; break
    c.samples=64; c.use_adaptive_sampling=True; c.adaptive_threshold=.1
    c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.max_bounces=4; c.diffuse_bounces=3; c.glossy_bounces=2; c.transparent_max_bounces=4; c.denoising_prefilter='FAST'
    c.sample_clamp_indirect=4; c.caustics_reflective=False; c.caustics_refractive=False; c.seed=7
    s.render.use_persistent_data=True; s.view_settings.view_transform='AgX'
    try: s.view_settings.look='AgX - Medium High Contrast'
    except Exception as e: print(e)
    s.render.image_settings.file_format='PNG'
    return s
def link(o,parent=None):
    bpy.context.scene.collection.objects.link(o)
    if parent: o.parent=parent
    return o
_m={}
def paint(hexc,rough=.42,wear=True,key=None):
    k=('p',hexc,rough,wear)
    if k in _m: return _m[k]
    m=bpy.data.materials.new('paint'); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links
    b=n['Principled BSDF']; col=lin(hexc)
    b.inputs['Roughness'].default_value=rough; b.inputs['Base Color'].default_value=col
    b.inputs['Coat Weight'].default_value=.25; b.inputs['Coat Roughness'].default_value=.25
    if wear:
        t=n.new('ShaderNodeTexCoord'); a=n.new('ShaderNodeTexNoise'); a.inputs['Scale'].default_value=2.2; a.inputs['Detail'].default_value=9; a.inputs['Roughness'].default_value=.68
        mp=n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1.6,1.6,.35)
        l.new(t.outputs['Object'],mp.inputs[0]); l.new(mp.outputs[0],a.inputs['Vector'])
        r=n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.32; r.color_ramp.elements[1].position=.7
        r.color_ramp.elements[0].color=tuple(c*.55 for c in col[:3])+(1,); r.color_ramp.elements[1].color=tuple(min(1,c*1.12) for c in col[:3])+(1,)
        l.new(a.outputs['Fac'] if 'Fac' in a.outputs else a.outputs[0],r.inputs[0]); l.new(r.outputs[0],b.inputs['Base Color'])
        q=n.new('ShaderNodeMapRange'); q.inputs[3].default_value=rough+.2; q.inputs[4].default_value=rough-.1
        l.new(a.outputs[0],q.inputs[0]); l.new(q.outputs[0],b.inputs['Roughness'])
    _m[k]=m; return m
def simple(hexc,rough=.5,metal=0,emit=0,emitc=None):
    k=('s',hexc,rough,metal,emit,emitc)
    if k in _m: return _m[k]
    m=bpy.data.materials.new('s'); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=lin(hexc); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if emit: b.inputs['Emission Color'].default_value=lin(emitc or hexc); b.inputs['Emission Strength'].default_value=emit
    if emit>9: m.cycles.emission_sampling='NONE'
    _m[k]=m; return m
def mesh(name,v,f,mat,parent=None,smooth=False,bevel=0):
    me=bpy.data.meshes.new(name); me.from_pydata(v,[],f); me.update(); me.materials.append(mat)
    if smooth:
        for p in me.polygons: p.use_smooth=True
    o=link(bpy.data.objects.new(name,me),parent)
    if bevel:
        b=o.modifiers.new('b','BEVEL'); b.width=bevel; b.segments=2; b.limit_method='ANGLE'
    return o
def box(c,s,mat,parent=None,bevel=.008,rot=None):
    x,y,z=(a/2 for a in s)
    v=[(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)]
    f=[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
    o=mesh('box',v,f,mat,parent,bevel=bevel); o.location=c
    if rot: o.rotation_euler=rot
    return o
def cyl(a,b,r,mat,parent=None,n=20,r2=None):
    a,b=Vector(a),Vector(b); d=b-a; q=d.to_track_quat('Z','Y'); v=[];f=[]; r2=r if r2 is None else r2
    for i in range(n):
        t=2*math.pi*i/n; v.append((r*math.cos(t),r*math.sin(t),0))
    for i in range(n):
        t=2*math.pi*i/n; v.append((r2*math.cos(t),r2*math.sin(t),d.length))
    f=[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]+[tuple(range(n))[::-1],tuple(range(n,2*n))]
    o=mesh('cyl',v,f,mat,parent); o.location=a; o.rotation_mode='QUATERNION'; o.rotation_quaternion=q
    for p in o.data.polygons: p.use_smooth=len(p.vertices)==4
    return o
def sphere(c,r,mat,parent=None,seg=40):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg,ring_count=seg//2,radius=r,location=c); o=bpy.context.object
    o.data.materials.append(mat); bpy.ops.object.shade_smooth(); o.parent=parent; return o
def corr(L,Ht,mat,parent,period=.28,amp=.036,flip=1):
    """corrugated sheet in the local XZ plane, relief along -Y*flip"""
    pts=[]; n=max(1,round(L/period)); p=L/n
    for i in range(n):
        for u,d in ((0,0),(.25,0),(.5,1),(.75,1)): pts.append((i*p+u*p,d*amp*flip))
    pts.append((L,0)); v=[(x,-d,0) for x,d in pts]+[(x,-d,Ht) for x,d in pts]; k=len(pts)
    return mesh('corr',v,[(i,i+1,k+i+1,k+i) for i in range(k-1)],mat,parent)
def text(s,size,mat,parent,loc,rot=(math.pi/2,0,0),font='rozha',align='CENTER',ext=.001):
    c=bpy.data.curves.new('t','FONT'); c.body=s; c.size=size; c.align_x=align; c.align_y='CENTER'; c.extrude=ext
    c.font=bpy.data.fonts.load(R+font+'.ttf',check_existing=True); c.materials.append(mat)
    o=link(bpy.data.objects.new('t',c),parent); o.location=loc; o.rotation_euler=rot; return o
def arch(w,spring,rise,foils=9,seg=9,bulge=.34):
    """cusped Rajasthani arch outline, half-width w; from left foot to right foot"""
    env=[]
    N=240
    for i in range(N+1):
        t=i/N; a=math.pi*(1-t); x=w*math.cos(a); z=rise*(abs(math.sin(a))**.86)
        z+=.16*rise*max(0,1-abs(x)/(w*.42))**1.6
        env.append((x,spring+z))
    d=[0]
    for i in range(N): d.append(d[-1]+math.dist(env[i],env[i+1]))
    def at(s):
        for i in range(N):
            if d[i+1]>=s: k=(s-d[i])/max(1e-9,d[i+1]-d[i]); return tuple(env[i][j]+(env[i+1][j]-env[i][j])*k for j in (0,1))
        return env[-1]
    cu=[at(d[-1]*i/foils) for i in range(foils+1)]; out=[(-w,0)]
    for i in range(foils):
        a,b=cu[i],cu[i+1]; mx,mz=(a[0]+b[0])/2,(a[1]+b[1])/2; ch=math.dist(a,b); nx,nz=-(b[1]-a[1])/ch,(b[0]-a[0])/ch
        for k in range(seg):
            t=k/seg; h=math.sin(math.pi*t)**.8*bulge*ch
            if i==foils//2: h*=1+.25*math.sin(math.pi*t)**6
            out.append((a[0]+(b[0]-a[0])*t+nx*h,a[1]+(b[1]-a[1])*t+nz*h))
    out+= [cu[-1],(w,0)]; return out
def arch_wall(w,h,aw,spring,rise,thick,mat,parent,y,foils=9,trim=None):
    o=arch(aw,spring,rise,foils)
    c=bpy.data.curves.new('a','CURVE'); c.dimensions='2D'; c.fill_mode='BOTH'; c.extrude=thick/2; c.bevel_depth=.012; c.bevel_resolution=2
    pts=[(-w/2,0)]+o+[(w/2,0),(w/2,h),(-w/2,h)]
    s=c.splines.new('POLY'); s.points.add(len(pts)-1)
    for p,q in zip(s.points,pts): p.co=(q[0],q[1],0,1)
    s.use_cyclic_u=True; c.materials.append(mat); ob=link(bpy.data.objects.new('a',c),parent); ob.location=(0,y,.02); ob.rotation_euler=(math.pi/2,0,0)
    if trim:
        c=bpy.data.curves.new('tr','CURVE'); c.dimensions='3D'; c.bevel_depth=.02; c.bevel_resolution=3
        s=c.splines.new('POLY'); s.points.add(len(o)-1)
        for p,q in zip(s.points,o): p.co=(q[0],q[1],0,1)
        c.materials.append(trim); t=link(bpy.data.objects.new('tr',c),parent); t.location=(0,y-thick/2-.012,.02); t.rotation_euler=(math.pi/2,0,0)
    return ob
def area(loc,rot,sx,sy,power,col,parent=None):
    l=bpy.data.lights.new('l','AREA'); l.shape='RECTANGLE'; l.size=sx; l.size_y=sy; l.energy=power; l.color=lin(col)[:3]
    o=link(bpy.data.objects.new('l',l),parent); o.location=loc; o.rotation_euler=rot; return o
def container(color,loc=(0,0,0),rot=0,detail=True,inner='#F3E2C2',number=None,label=None,logo=False,open_=(0,0),floor=True,d=D):
    root=link(bpy.data.objects.new('C',None)); root.location=loc; root.rotation_euler=(0,0,rot)
    P=paint(color); dark=simple('#0b0a0a',.7); steel=simple('#8d8a86',.35,1); I=paint(inner,.6,False)
    w2=W/2; post=.11
    for x in (-w2+post/2,w2-post/2):
        for y in (post/2,d-post/2): box((x,y,H/2),(post,post,H),P,root)
        for z in (post/2+.03,H-post/2): box((x,d/2,z),(post*.8,d-.2,post),P,root)
    for y in (post/2,d-post/2):
        for z in (post/2+.03,H-post/2): box((0,y,z),(W-.2,post,post),P,root)
    for x in (-w2+.08,w2-.08):
        for y in (.09,d-.09):
            for z in (.06,H-.06):
                box((x,y,z),(.178,.19,.125),P,root,bevel=.012)
                if detail:
                    s=1 if x>0 else -1; f=-1 if y<1 else 1
                    box((x,y+f*.093,z),(.075,.012,.05),dark,root,.004); box((x+s*.087,y,z),(.012,.08,.05),dark,root,.004)
    for s in (-1,1):
        o=corr(d-.22,H-.24,P,root,flip=1); o.rotation_euler=(0,0,s*math.pi/2); o.location=(s*(w2-.045),.11 if s>0 else d-.11,.12)
        if inner:
            o=corr(d-.22,H-.24,I,root,flip=1); o.rotation_euler=(0,0,s*math.pi/2); o.location=(s*(w2-.055),.11 if s>0 else d-.11,.12)
    o=corr(W-.2,H-.24,P,root); o.rotation_euler=(0,0,math.pi); o.location=(w2-.1,d-.05,.12)
    o=corr(W-.2,H-.24,I,root); o.location=(-w2+.1,d-.07,.12)
    o=corr(d-.2,W-.2,P,root,amp=.02); o.rotation_euler=Matrix(((0,0,1),(1,0,0),(0,1,0))).to_euler(); o.location=(-w2+.1,.1,H-.03)
    box((0,d/2,H-.075),(W-.2,d-.2,.02),I,root,0)
    if floor:
        fl=bpy.data.materials.get('ply') or None
        if not fl:
            fl=simple('#6b4326',.38); fl.name='ply'
        box((0,d/2,.11),(W-.12,d-.12,.05),fl,root,0)
    dw=(W-2*post-.02)/2; dh=H-.3; doors=[]
    for s,op in ((-1,open_[0]),(1,open_[1])):
        pv=link(bpy.data.objects.new('door',None),root); pv.location=(s*(w2-post+.02),.02,.15); pv.rotation_euler=(0,0,s*op); doors.append(pv)
        cx=-s*dw/2; t=.05
        for x in (cx-dw/2+.04,cx+dw/2-.04): box((x,0,dh/2),(.08,t,dh),P,pv,.006)
        for z in (.04,dh-.04): box((cx,0,z),(dw-.1,t,.08),P,pv,.006)
        o=corr(dh-.12,dw-.12,P,pv,period=.43,amp=.026); o.rotation_euler=(0,-math.pi/2,0); o.location=(cx+dw/2-.06,.005,.06)
        box((cx,.02,dh/2),(dw-.1,.012,dh-.1),I,pv,0)
        for z in (.002,dh-.002): box((cx,-.012,z),(dw,.03,.018),dark,pv,0)
        box((cx-s*(dw/2),-.01,dh/2),(.014,.045,dh),dark,pv,0)
        if detail:
            for k in (.2,.68):
                x=cx+s*dw/2-s*dw*k-s*.06; cyl((x,-.075,-.06),(x,-.075,dh+.06),.017,steel,pv)
                for z in (.0,dh): box((x,-.07,z),(.07,.045,.05),steel,pv,.006)
                for z in (.45,1.0,1.7): box((x,-.06,z),(.09,.03,.045),P,pv,.006)
                hz=.92; box((x-s*.17,-.105,hz),(.36,.016,.034),steel,pv,.005); box((x-s*.32,-.07,hz-.02),(.05,.05,.11),P,pv,.006)
            for z in (.2,.8,1.45,2.05): box((s*.03,-.03,z),(.1,.04,.12),P,pv,.01)
        white=simple('#f4e7cf',.6)
        if s>0 and number: text(number,.32,white,pv,(cx+.07,-.036,1.72),font='anek')
        if s>0 and label:
            for i,q in enumerate(label): text(q,.125,white,pv,(cx+.07,-.036,1.42-i*.145),font='anek')
        if s<0 and logo:
            im=bpy.data.images.load(R+'logo.png',check_existing=True); m=bpy.data.materials.new('logo'); m.use_nodes=True; n=m.node_tree.nodes; q=n.new('ShaderNodeTexImage'); q.image=im
            b=n['Principled BSDF']; m.node_tree.links.new(q.outputs[0],b.inputs['Base Color']); m.node_tree.links.new(q.outputs[1],b.inputs['Alpha']); b.inputs['Roughness'].default_value=.45
            ww,hh=.92,.92*650/1024; me=bpy.data.meshes.new('lg'); me.from_pydata([(-ww/2,0,-hh/2),(ww/2,0,-hh/2),(ww/2,0,hh/2),(-ww/2,0,hh/2)],[],[(0,1,2,3)]); u=me.uv_layers.new()
            for i,uv in enumerate(((0,0),(1,0),(1,1),(0,1))): u.data[i].uv=uv
            me.materials.append(m); o=link(bpy.data.objects.new('lg',me),pv); o.location=(cx,-.04,1.5)
    return root,doors
def camera(loc,target,lens=35):
    s=bpy.context.scene; c=s.camera
    if not c: c=link(bpy.data.objects.new('cam',bpy.data.cameras.new('cam'))); s.camera=c; c.data.clip_start=.02
    c.data.lens=lens; c.location=loc; c.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return c

def fit(o,w):
    """shrink a text object until it is at most w wide"""
    bpy.context.view_layer.update(); k=o.dimensions.x
    if k>w: o.data.size*=w/k
    return o
def fleet(colors,floor=False,detail=True):
    """one hidden master per colour; returns a function that places cheap linked copies"""
    masters={}
    for c in colors:
        rt,_=container(c,(0,0,-90),detail=detail,floor=floor); masters[c]=[rt]+list(rt.children_recursive)
    def put(c,loc,rot=0):
        mp={}
        for o in masters[c]:
            k=o.copy(); mp[o]=k; bpy.context.scene.collection.objects.link(k)
        for o,k in mp.items():
            if o.parent in mp: k.parent=mp[o.parent]
        r=mp[masters[c][0]]; r.location=loc; r.rotation_euler=(0,0,rot); return r
    return put
def sm(a,b,t): t=max(0,min(1,(t-a)/(b-a))); return t*t*(3-2*t)
def dusk(s,strength=1.5):
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; n=w.node_tree.nodes; l=w.node_tree.links
    tc=n.new('ShaderNodeTexCoord'); sp=n.new('ShaderNodeSeparateXYZ'); r=n.new('ShaderNodeValToRGB'); l.new(tc.outputs['Generated'],sp.inputs[0]); l.new(sp.outputs[2],r.inputs[0]); l.new(r.outputs[0],n['Background'].inputs[0])
    e=r.color_ramp.elements; e[0].position=0; e[0].color=lin('#ff9a3d'); e[1].position=1; e[1].color=lin('#070818')
    for p,c in ((.05,'#f2602c'),(.12,'#b02a3a'),(.24,'#54204f'),(.45,'#1a1638')): e.new(p).color=lin(c)
    n['Background'].inputs[1].default_value=strength
def frames(prefix,fr,n,size,samples,s,pose):
    """render the listed frames, coarse to fine, skipping any already on disk"""
    import time
    s.cycles.samples=samples; s.render.resolution_x,s.render.resolution_y=size
    for i in sorted(fr,key=lambda i:(i%8!=0,i%4!=0,i%2!=0,i)):
        f=R+f'out/{prefix}{i:03d}.png'
        if os.path.exists(f): continue
        t0=time.time(); pose(i/(n-1)); s.render.filepath=f; bpy.ops.render.render(write_still=True); print('T',prefix,i,round(time.time()-t0,1),flush=True)
def arg_frames(a,n): return range(n) if a=='all' else [int(x) for x in a.split(',')]
