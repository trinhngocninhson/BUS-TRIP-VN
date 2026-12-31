import json,struct,gzip
import numpy as np
A='npm/ara3d-data-1.4.0/package/assets/'
def load(p):
    b=open(A+p,'rb').read(); b=gzip.decompress(b) if b[:2]==b'\x1f\x8b' else b
    n=struct.unpack('<I',b[4:8])[0]; j=json.loads(b[8:8+n]); o=8+n
    T={'Float32Array':'<f4','Uint32Array':'<u4','Int32Array':'<i4','Uint16Array':'<u2','Int16Array':'<i2','Uint8Array':'u1','Int8Array':'i1'}
    return j['meta'],{a['name']:np.frombuffer(b,T[a['type']],a['length'],o+a['offset']) for a in j['arrays']}
