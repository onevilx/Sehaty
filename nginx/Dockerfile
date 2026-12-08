FROM nginx:alpine

RUN apk add --no-cache openssl

CMD ["sh", "-ec", "\
    umask 077; \
    mkdir -p /etc/nginx/certs; \
    cd /etc/nginx/certs; \
    if [ ! -s selfsigned.crt ] || [ ! -s selfsigned.key ]; then \
        stage=$(mktemp -d .tls.XXXXXX); \
        trap 'rm -rf -- \"$stage\"' EXIT; \
        openssl req -x509 -newkey rsa:2048 -noenc -sha256 -days 365 \
            -subj '/CN=localhost' \
            -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1' \
            -keyout \"$stage/selfsigned.key\" -out \"$stage/selfsigned.crt\"; \
        rm -f selfsigned.crt; \
        mv -f \"$stage/selfsigned.key\" selfsigned.key; \
        mv -f \"$stage/selfsigned.crt\" selfsigned.crt; \
        rmdir \"$stage\"; \
        trap - EXIT; \
    fi; \
    chmod 0600 selfsigned.key; \
    exec /docker-entrypoint.sh nginx -g 'daemon off;'"]

