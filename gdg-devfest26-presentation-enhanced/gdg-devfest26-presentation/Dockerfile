FROM nginx:1.29-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html icon.png /usr/share/nginx/html/
COPY assets /usr/share/nginx/html/assets
COPY companion /usr/share/nginx/html/companion
COPY companion.htpasswd /etc/nginx/companion.htpasswd
