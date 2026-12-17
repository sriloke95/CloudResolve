set -eu
npm ci --prefix client --include=dev
VITE_PUBLIC_DEMO=true npm run build --prefix client
npm ci --prefix server --include=dev
cd server
export MONGOMS_DOWNLOAD_DIR="$PWD/.mongo-bin"
export MONGOMS_VERSION=8.0.16
export MONGOMS_DISTRO=debian-12
node --input-type=module -e "import {MongoBinary} from 'mongodb-memory-server-core'; await MongoBinary.getPath()"
