# Source this file on Ubuntu runners before building Pillow. No sudo required.
# Unpack signed distribution packages only in the job's temporary directory.
jpeg_root=$(mktemp -d "${RUNNER_TEMP:?}/jpeg.XXXXXXXX")
(
  cd "$jpeg_root"
  mkdir -p lists/partial
  opts=(-o "Dir::State::Lists=$jpeg_root/lists" -o 'Dir::Cache::pkgcache=' -o 'Dir::Cache::srcpkgcache=')
  if ! apt-get download libjpeg-turbo8-dev libjpeg-turbo8; then
    apt-get "${opts[@]}" update -qq
    apt-get "${opts[@]}" download libjpeg-turbo8-dev libjpeg-turbo8
  fi
  for archive in ./*.deb; do dpkg-deb -x "$archive" .; done
)
arch=$(gcc -print-multiarch)
export CFLAGS="-I$jpeg_root/usr/include -I$jpeg_root/usr/include/$arch ${CFLAGS:-}"
export LDFLAGS="-L$jpeg_root/usr/lib/$arch ${LDFLAGS:-}"
export LD_LIBRARY_PATH="$jpeg_root/usr/lib/$arch${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
