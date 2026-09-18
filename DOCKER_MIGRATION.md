# Qaromi Care Docker deployment

Production runs the web container on host port `5173` and the API container on
host networking at port `13000`. The API uses host networking because the
existing MariaDB service is local to the NAS.

Build and run a parallel staging web on port `15173`:

```sh
docker compose -f compose.care.yaml build
CARE_WEB_PORT=15173 docker compose -f compose.care.yaml up -d
curl -fsS http://127.0.0.1:15173/api/health
```

Cut over after API, login, upload, and static asset smoke tests pass:

```sh
pm2 stop qaromi-api qaromi-web
docker compose -f compose.care.yaml up -d --force-recreate web
curl -fsS http://127.0.0.1:5173/api/health
pm2 delete qaromi-api qaromi-web
pm2 save
```

Rollback:

```sh
docker compose -f compose.care.yaml down
pm2 start /volume1/web/dvgt_qaromi2/ecosystem.config.cjs --only qaromi-api,qaromi-web
pm2 save
```

The old PM2 ecosystem config and build artifacts are intentionally retained for
rollback.
