ARG NODE_IMAGE=node:24-alpine
FROM ${NODE_IMAGE}
WORKDIR /app
COPY package.json ./
COPY shared/state.js ./shared/
COPY server/index.js ./server/
RUN mkdir -p /data && chown node:node /data
ENV HOST=0.0.0.0 PORT=8768 DATA_DIR=/data
USER node
EXPOSE 8768
CMD ["node", "server/index.js"]
