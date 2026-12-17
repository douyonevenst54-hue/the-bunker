"""Render inventory from the web meshes. Run from repo root with Blender 4.3+ and Node 24.
blender -b -t 4 -P scripts/render-water.py
"""
import bpy, json, subprocess, mathutils, os
bpy.ops.wm.read_factory_settings(use_empty=True)
data = json.loads(subprocess.check_output(['node','--input-type=module','-e',
    'import {buildProduct,products} from "./lib/waterModels.ts"; console.log(JSON.stringify(Object.fromEntries(products.map(p=>[p,buildProduct(p)]))))']))
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=32
scene.cycles.use_denoising=False
scene.render.resolution_x=scene.render.resolution_y=160
scene.render.resolution_percentage=100
scene.render.film_transparent=True
scene.view_settings.view_transform='Standard'
scene.world=bpy.data.worlds.new("Studio")
scene.world.color=(.42,.43,.46)
bpy.ops.object.camera_add()
cam=scene.camera=bpy.context.object
cam.data.type='ORTHO'
for loc,power,size in [((-2,-3,4),135,3),((3,1,2),72,2)]:
    bpy.ops.object.light_add(type='AREA',location=loc)
    ob=bpy.context.object
    ob.data.energy=power
    ob.data.size=size
    ob.rotation_euler=(-ob.location).to_track_quat('-Z','Y').to_euler()
for name,obj in data.items():
    if os.getenv('ONLY_NEW') and name not in list(data)[13:]: continue
    v=obj['xyz']
    verts=[(v[i],-v[i+2],v[i+1]) for i in range(0,len(v),3)]
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],[(i,i+1,i+2) for i in range(0,len(verts),3)])
    model=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(model)
    palette=list(dict.fromkeys(obj['colors']))
    for c in palette:
        mat=bpy.data.materials.new(c)
        mat.diffuse_color=tuple((x/255)**2.2 for x in bytes.fromhex(c[1:]))+(1,)
        mesh.materials.append(mat)
    for p,c in zip(mesh.polygons,obj['colors']):p.material_index=palette.index(c)
    cam.location=(.66,-4,2.95 if name in ('paper-filter','gauze','kettle-grill') else 1.29)
    cam.rotation_euler=(-cam.location).to_track_quat('-Z','Y').to_euler()
    rot=cam.rotation_euler.to_matrix()
    pts=[rot.inverted()@mathutils.Vector(p) for p in verts]
    bounds=[(min(p[i] for p in pts),max(p[i] for p in pts)) for i in range(3)]
    cam.data.ortho_scale=max(b-a for a,b in bounds[:2])*1.09
    cam.location+=rot@mathutils.Vector([(a+b)/2 for a,b in bounds])
    scene.render.filepath=os.path.abspath('public/supplies/'+name+'.png')
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(model,do_unlink=True)
