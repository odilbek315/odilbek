# HTTPS for the bundled Nginx

HTTPS is off by default. To enable it:

1. Put your certificate chain and key here as `fullchain.pem` and `privkey.pem`
   (this directory is mounted read-only at `/etc/nginx/ssl/`). Never commit them.
2. In `docker/nginx/nginx.conf`, uncomment the redirect server and the
   `listen 443 ssl` server, remove (or replace with the redirect) the plain
   port-80 content server, and copy the `location` blocks into the 443 server.
3. In `docker-compose.yml`, uncomment `"443:443"` and the
   `./docker/nginx/ssl:/etc/nginx/ssl:ro` volume of the `client` service.
4. Set `CLIENT_ORIGIN` and `PUBLIC_URL` in `.env.docker` to the `https://` URL.
5. `docker compose --env-file .env.docker up -d --build client`
