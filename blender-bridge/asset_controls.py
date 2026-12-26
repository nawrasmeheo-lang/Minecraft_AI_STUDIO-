"""Optional Blender bridge for explicit Lecx skin and Mine-imator object tracks."""
import bpy
import os

def apply_skin(objects, image_path, material_nodes):
    """material_nodes: {exact material name: [exact image node names]}.
    Copy materials per actor; preserve UVs, geometry, alpha and node links.
    Call on an independently duplicated/appended actor, not a shared source.
    """
    path = bpy.path.abspath(image_path)
    if not os.path.isfile(path):
        raise ValueError("Skin not found: " + path)
    image = bpy.data.images.load(path, check_existing=True)
    if image.size[0] not in (64, 128) or image.size[1] != image.size[0]:
        raise ValueError("Expected 64x64 or 128x128 Minecraft skin")
    if not material_nodes or any(not isinstance(ns, list) or not ns for ns in material_nodes.values()):
        raise ValueError("Explicit nonempty material/node mapping required")
    available = {slot.material.name for obj in objects if obj.type == 'MESH' for slot in obj.material_slots if slot.material}
    missing = set(material_nodes) - available
    if missing:
        raise ValueError("Skin materials not present on actor: " + str(sorted(missing)))
    copies, hits = {}, set()
    for obj in objects:
        if obj.type != 'MESH':
            continue
        for slot in obj.material_slots:
            original = slot.material
            if not original or original.name not in material_nodes:
                continue
            if original not in copies:
                clone = original.copy()
                if not clone.use_nodes:
                    raise ValueError("Material has no nodes: " + original.name)
                for node_name in material_nodes[original.name]:
                    node = clone.node_tree.nodes.get(node_name)
                    if not node or node.type != 'TEX_IMAGE':
                        raise ValueError("Missing image node: " + original.name + "/" + node_name)
                    node.image = image
                    node.interpolation = 'Closest'
                    hits.add((original.name, node_name))
                copies[original] = clone
            slot.material = copies[original]
    expected = {(m, n) for m, ns in material_nodes.items() for n in ns}
    if hits != expected:
        raise ValueError("Unresolved skin mappings: " + str(expected - hits))

def apply_part_tracks(actor, objects, mapping):
    """Animate Mine-imator parts as objects, not armature bones.
    mapping: {semantic part: exact Blender object name}. Tracks use
    actor.parts = [{name, keys:[{frame,rotation?,position?,scale?}]}].
    Rotations are local XYZ degrees, positions local Blender units.
    """
    from math import radians
    index = {}
    for obj in objects:
        index.setdefault(obj.name, []).append(obj)
    for track in actor.get('parts', []):
        name = mapping.get(track['name'])
        candidates = index.get(name, [])
        if len(candidates) != 1:
            raise ValueError("Unresolved/ambiguous part: " + str(track['name']))
        obj = candidates[0]
        for key in track['keys']:
            frame = key['frame']
            if 'rotation' in key:
                obj.rotation_mode = 'XYZ'
                obj.rotation_euler = [radians(v) for v in key['rotation']]
                obj.keyframe_insert(data_path='rotation_euler', frame=frame)
            for field in ('position', 'scale'):
                if field in key:
                    if len(key[field]) != 3:
                        raise ValueError("Expected three values: " + field)
                    attr = 'location' if field == 'position' else 'scale'
                    setattr(obj, attr, key[field])
                    obj.keyframe_insert(data_path=attr, frame=frame)
