# CareGrid sync server + web app. No npm packages are needed at run time.
FROM node:22-alpine
WORKDIR /app
COPY server ./server
COPY www ./www
ENV PORT=8790 DATA_DIR=/data
VOLUME /data
EXPOSE 8790
USER node
HEALTHCHECK --interval=60s --timeout=5s CMD wget -qO- http://localhost:8790/api/health || exit 1
CMD ["node", "server/server.js"]
