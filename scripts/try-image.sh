#!/usr/bin/env bash
# Starts an image with the Compose file of the NAS, and checks that it protects and keeps its data.
# Usage: scripts/try-image.sh <image>
set -euo pipefail

image=$1
folder=$(mktemp -d)
project=orrery-try-$$
network=$project

# The same file, except for what is filled in on the NAS and what would clash with a real deployment
sed -e "s|image: .*|image: $image|" -e 's|pull_policy: .*|pull_policy: never|' \
  -e "s|container_name: .*|container_name: $project|" -e "s|PASSWORD: ''|PASSWORD: one push-up|" \
  -e "s|proxynet-ipv6|$network|g" docker-compose.yml >"$folder/docker-compose.yml"
compose() { docker compose --project-name "$project" --file "$folder/docker-compose.yml" "$@"; }
cleanup() {
  compose logs --tail 30 || true
  compose down || true
  docker network rm "$network" || true
}
trap cleanup EXIT
docker network create "$network" >/dev/null

wait_until_healthy() {
  for _ in $(seq 60); do
    [ "$(docker inspect --format '{{.State.Health.Status}}' "$project")" = healthy ] && return
    sleep 1
  done
  echo 'The container did not become healthy' >&2
  return 1
}
# Talks to the app from another container on the proxy's network, like the proxy does
ask() { docker run --rm --network "$network" "$image" node -e "$1"; }

compose up --detach
wait_until_healthy
ask "
  const app = 'http://$project:3000', json = { 'content-type': 'application/json' };
  const expect = (is, should, what) => { if (is !== should) throw new Error(what + ': ' + is); };
  expect((await fetch(app)).status, 200, 'page');
  expect((await fetch(app + '/api/rocks')).status, 401, 'rocks without login');
  const login = await fetch(app + '/api/session', { method: 'POST', headers: { ...json, 'x-forwarded-proto': 'https' }, body: JSON.stringify({ password: 'one push-up' }) });
  expect(login.status, 204, 'login');
  const cookie = login.headers.get('set-cookie');
  expect(cookie.includes('Secure'), true, 'secure cookie');
  const rock = { id: 'rock-of-the-image-test', date: '2027-01-02', outline: [[1, 0], [-0.5, 0.8], [-0.5, -0.8]], line: null, size: 0.1, colour: 3, note: '', undoUntil: 0 };
  const added = await fetch(app + '/api/rocks', { method: 'POST', headers: { ...json, cookie: cookie.split(';')[0] }, body: JSON.stringify(rock) });
  expect(added.status, 201, 'adding a rock');
"
[ "$(docker exec "$project" stat -c %U /proc/1)" = node ] || { echo 'The server runs as root' >&2; exit 1; }

# A new container with the same folder, as after an update. Stopping has to leave one complete database file.
compose down
files=$(docker run --rm --volume "$folder/data:/data" "$image" ls /data)
[ "$files" = orrery.db ] || { echo "Stopping left more than the database: $files" >&2; exit 1; }
compose up --detach
wait_until_healthy
ask "
  const app = 'http://$project:3000';
  const login = await fetch(app + '/api/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: 'one push-up' }) });
  const { rocks } = await (await fetch(app + '/api/rocks', { headers: { cookie: login.headers.get('set-cookie').split(';')[0] } })).json();
  if (rocks.length !== 1) throw new Error('The rock was not kept');
"
echo 'The image works and keeps its data'
