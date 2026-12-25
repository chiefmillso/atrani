import io,re,json,sys,requests,pyarrow.parquet as pq,shapely
from concurrent.futures import ThreadPoolExecutor
B="https://overturemaps-us-west-2.s3.amazonaws.com/";R="release/2026-12-16.0/theme="
BB=(14.592,40.626,14.626,40.646)
S=requests.Session();S.mount('https://',requests.adapters.HTTPAdapter(pool_maxsize=48,max_retries=4))
class H(io.RawIOBase):
    def __init__(s,k,n):s.u=B+k;s.n=n;s.p=0
    def seekable(s):return True
    def readable(s):return True
    def tell(s):return s.p
    def seek(s,o,w=0):s.p=o if w==0 else(s.p+o if w==1 else s.n+o);return s.p
    def read(s,n=-1):
        if n<0:n=s.n-s.p
        if n==0:return b''
        r=S.get(s.u,headers={'Range':f'bytes={s.p}-{s.p+n-1}'},timeout=60);r.raise_for_status();s.p+=len(r.content);return r.content
def one(a):
    k,n=a
    f=pq.ParquetFile(H(k,n),pre_buffer=False);out=[]
    names={f.metadata.row_group(0).column(i).path_in_schema:i for i in range(f.metadata.num_columns)} if f.metadata.num_row_groups else {}
    for g in range(f.metadata.num_row_groups):
        m=f.metadata.row_group(g);st=lambda c:m.column(names['bbox.'+c]).statistics
        if st('xmin').min>BB[2] or st('xmax').max<BB[0] or st('ymin').min>BB[3] or st('ymax').max<BB[1]:continue
        t=f.read_row_group(g)
        import pyarrow.compute as pc
        b=t['bbox'].combine_chunks();q=lambda c:pc.struct_field(b,c)
        mask=pc.and_(pc.and_(pc.less(q('xmin'),BB[2]),pc.greater(q('xmax'),BB[0])),pc.and_(pc.less(q('ymin'),BB[3]),pc.greater(q('ymax'),BB[1])))
        out+=t.filter(mask).to_pylist()
    return out
for t in sys.argv[1:]:
    x=S.get(B+"?list-type=2&prefix="+R+t+"/").text
    ks=[(k,int(n)) for k,n in re.findall(r'<Key>(.*?)</Key>.*?<Size>(\d+)</Size>',x) if k.endswith('parquet')]
    with ThreadPoolExecutor(24) as e:rows=sum(e.map(one,ks),[])
    fs=[]
    for r in rows:
        g=shapely.from_wkb(r.pop('geometry'));r.pop('bbox')
        fs.append({'type':'Feature','geometry':json.loads(shapely.to_geojson(g)),'properties':{k:v for k,v in r.items() if v is not None}})
    fn='data/'+t.split('=')[-1]+'.geojson';json.dump({'type':'FeatureCollection','features':fs},open(fn,'w'),default=str);print(t,len(fs),flush=True)
