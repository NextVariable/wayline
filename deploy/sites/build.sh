set -eu
mkdir -p dist/server dist/.openai
cp .openai/hosting.json dist/.openai/
python3 - <<'PY'
from pathlib import Path
import json,base64
d=Path('upstream/dist-hosted')
a={'/'+str(f.relative_to(d)):(base64.b64encode(f.read_bytes()).decode() if f.suffix==".webp" else f.read_text()) for f in d.rglob('*') if f.is_file()}
assert '/index.html' in a and any('PersonalLive' in key for key in a)
Path('worker/assets.js').write_text('export default '+json.dumps(a,ensure_ascii=False))
PY
upstream/node_modules/.bin/esbuild worker/index.js --bundle --loader:.html=text --platform=neutral --format=esm --external:node:* --outfile=dist/server/index.js
