#!/usr/bin/env bash
set -euo pipefail

VERSION="${1:-}"

if [[ -z "$VERSION" ]]; then
  echo "Verwendung: $0 <version>"
  echo "Beispiel:   $0 1.0.0"
  exit 1
fi

echo "==> Images bauen..."
docker compose -f docker-compose.dev.yml build

echo "==> Als :latest pushen..."
docker compose -f docker-compose.dev.yml push

echo "==> Versionstag :$VERSION setzen und pushen..."
docker tag soschlegel/immo-handler-backend:latest soschlegel/immo-handler-backend:"$VERSION"
docker tag soschlegel/immo-handler-frontend:latest soschlegel/immo-handler-frontend:"$VERSION"
docker tag soschlegel/immo-handler-nginx:latest soschlegel/immo-handler-nginx:"$VERSION"
docker push soschlegel/immo-handler-backend:"$VERSION"
docker push soschlegel/immo-handler-frontend:"$VERSION"
docker push soschlegel/immo-handler-nginx:"$VERSION"

echo "==> Git-Tag v$VERSION setzen..."
git tag -a "v$VERSION" -m "Release v$VERSION"
git push origin "v$VERSION"

echo ""
echo "Release v$VERSION fertig."
echo "  backend:  docker.io/soschlegel/immo-handler-backend:$VERSION"
echo "  frontend: docker.io/soschlegel/immo-handler-frontend:$VERSION"
