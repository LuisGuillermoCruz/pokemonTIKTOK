"""Local Pokémon Database Black/White back animations, matching the front pack."""
import json,subprocess,concurrent.futures,hashlib
from pathlib import Path
root=Path(__file__).resolve().parent.parent
catalog=json.loads((root/'assets/pokemon/catalog.json').read_text())
folder=root/'assets/pokemon/back';folder.mkdir(exist_ok=True)
def fetch(p):
 url=f"https://img.pokemondb.net/sprites/black-white/anim/back-normal/{p['slug']}.gif"
 dest=folder/(p['slug']+'.gif')
 subprocess.run(['curl','--retry','2','-fsSL',url,'-o',str(dest)],check=True)
 data=dest.read_bytes()
 if data[:6] not in (b'GIF89a',b'GIF87a'):raise ValueError(p['slug'])
 return {'id':p['id'],'file':str(dest.relative_to(root)),'url':url,'sha256':hashlib.sha256(data).hexdigest()}
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:files=list(pool.map(fetch,catalog))
(folder/'sources.json').write_text(json.dumps({'provider':'Pokémon Database','gallery':'https://pokemondb.net/sprites','note':'Black/White animated front/back, not free 3D rotation.','files':files},indent=2))
print(f'Downloaded and validated {len(files)} back animations.')
