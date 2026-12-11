import json,struct,os
import numpy as np
CT={5126:('f',4),5125:('I',4),5123:('H',2),5121:('B',1)}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def acc(g,binb,i):
    a=g['accessors'][i];bv=g['bufferViews'][a['bufferView']]
    dt={5126:np.float32,5125:np.uint32,5123:np.uint16,5121:np.uint8}[a['componentType']]
    n=NC[a['type']];off=bv.get('byteOffset',0)+a.get('byteOffset',0)
    stride=bv.get('byteStride',0)
    if stride and stride!=n*np.dtype(dt).itemsize:
        raw=np.frombuffer(binb,np.uint8,count=stride*a['count'],offset=off).reshape(a['count'],stride)
        return raw[:,:n*np.dtype(dt).itemsize].copy().view(dt).reshape(a['count'],n)
    return np.frombuffer(binb,dt,count=a['count']*n,offset=off).reshape(a['count'],n)
def load(f):
    """returns list of (P[N,3] world E,N,H ; idx[M,3]; color[N,k] or None)"""
    g=json.load(open(f));d=os.path.dirname(f)
    binb=open(os.path.join(d,g['buffers'][0]['uri']),'rb').read()
    m=g['nodes'][0].get('matrix');ox,oy,oz=m[12],m[13],m[14]
    out=[]
    for me in g['meshes']:
        for p in me['primitives']:
            P=acc(g,binb,p['attributes']['POSITION']).astype(np.float64)
            W=np.stack([P[:,0]+ox,P[:,1]-oz,P[:,2]+oy],1)
            I=acc(g,binb,p['indices']).reshape(-1,3).astype(np.int64)
            C=acc(g,binb,p['attributes']['COLOR_0']) if 'COLOR_0' in p['attributes'] else None
            out.append((W,I,C))
    return out
