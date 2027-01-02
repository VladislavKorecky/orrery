# Operations

How Orrery gets onto the home NAS, and how it is looked after there. What the NAS can and cannot do is described in [Architecture](architecture.md#hosting).

## Image

Every change on `main` is checked, built for `linux/amd64` and published by GitHub Actions as `ghcr.io/vladislavkorecky/orrery`. The tag `latest` follows `main`, and every commit also has a tag with its full hash. Before publishing, [`scripts/try-image.sh`](../scripts/try-image.sh) starts the image with the Compose file of the NAS, logs in, adds a rock and replaces the container to see that the rock is still there. It also runs on a computer with Docker:

```sh
docker build --platform linux/amd64 --tag orrery . && scripts/try-image.sh orrery
```

GitHub creates the package as private. After the first publishing it has to be made public once, in the settings of the package, or the NAS cannot load it.

## First start

1. Paste [`docker-compose.yml`](../docker-compose.yml) into the Docker UI of the NAS.
2. Fill in `PASSWORD`, at least 8 characters, with every `$` written as `$$`. The filled-in copy exists only on the NAS.
3. Start the project. It is ready when its state is "healthy", within about a minute.
4. Open the app over its public address, log in, and install it from the browser.

If the container keeps restarting, its log says why; most likely the password is missing or too short.

## Reverse proxy

The proxy in front ends HTTPS and forwards to `http://orrery:3000` on the Docker network `proxynet-ipv6`. Requests are at most 1 MB, and there are no WebSockets and no streaming. Without `X-Forwarded-Proto` the login works, but its cookie is not limited to HTTPS. If the address of the container is looked up only once, as nginx does with a plain `proxy_pass`, the proxy has to be reloaded after every update.

```nginx
location / {
    # Looks up the address again and again, because the container gets a new one with every update
    resolver 127.0.0.11 valid=10s;
    set $orrery http://orrery:3000;
    proxy_pass $orrery;
    proxy_set_header Host              $host;
    proxy_set_header X-Real-IP         $remote_addr;
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

## Updates

Deploying the project again loads the latest image. Only restarting it keeps the version it has. Changes to the database happen by themselves at the next start. To stay on one version or go back to it, replace `latest` with the hash of a commit; a version that is older than the database refuses to start, and leaves the data alone.

Open apps notice a new version when they come back into view, and load it by themselves.

## Data

Everything is in the folder `data` next to the Compose file: `orrery.db`, and while the app runs also `orrery.db-wal` and `orrery.db-shm`. It is the only copy, and there is no automatic backup yet. To copy it by hand, stop the project first, and copy the whole folder.
