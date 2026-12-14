"""Open the running tunnel in solid LandsD building shells and road decks."""
import numpy as np


def outside(triangle, planes):
    """Keep the portions outside a convex volume, preserving winding."""
    polygon = list(triangle)
    for normal, limit in planes:
        inside, clipped = [], []
        a = polygon[-1]
        da = a @ normal - limit
        for b in polygon:
            db = b @ normal - limit
            if (da > 0) != (db > 0):
                edge = a + (b-a) * (da/(da-db))
                clipped.append(edge)
                inside.append(edge)
            (clipped if db > 0 else inside).append(b)
            a, da = b, db
        for k in range(2, len(clipped)):
            yield (clipped[0], clipped[k-1], clipped[k])
        if len(inside) < 3:
            break
        polygon = inside


def clear(triangles, normals, line, offset, stations):
    low, high = triangles.min(axis=1), triangles.max(axis=1)
    # Only subdivide faces near the surveyed right of way.
    near = np.zeros(len(low), bool)
    for p in line[::10]:
        near |= ((low[:,0]<p[0]+20)&(high[:,0]>p[0]-20)&
                 (low[:,2]<p[2]+20)&(high[:,2]>p[2]-20)&
                 (low[:,1]<p[1]+19)&(high[:,1]>p[1]-14))
    if not near.any():
        return triangles, normals
    work, face = triangles[near], normals[near]
    for i in range(0,len(line)-1,5):
        j = min(i+5,len(line)-1)
        a,b = line[i], line[j]
        middle = (a+b)/2
        pick = ((work.min(1) < middle+12) & (work.max(1) > middle-12)).all(1)
        if not pick.any():
            continue
        axis = (b-a)/np.linalg.norm(b-a)
        side = np.array([axis[2],0,-axis[0]])
        side /= np.linalg.norm(side)
        up = np.cross(axis,side)
        width = 6.6 if any(i-10 <= k <= j+10 for k in stations) else 4.6+max(offset[i:j+1])
        planes = [(n,n@middle+r) for n,r in (
            (axis,np.linalg.norm(b-a)/2+.75),(-axis,np.linalg.norm(b-a)/2+.75),
            (side,width),(-side,width),(up,5.9),(-up,.35))]
        # Don't split triangles completely clear of this section.
        ids = np.flatnonzero(pick)
        for n,d in planes:
            ids = ids[(work[ids] @ n <= d).any(1)]
        if not len(ids):
            continue
        fragments, ns = [], []
        for k in ids:
            for tri in outside(work[k],planes):
                fragments.append(tri)
                ns.append(face[k])
        work = np.concatenate([np.delete(work,ids,0),np.reshape(fragments,(-1,3,3))])
        face = np.concatenate([np.delete(face,ids,0),np.reshape(ns,(-1,3))])
    return np.concatenate([triangles[~near],work]), np.concatenate([normals[~near],face])
