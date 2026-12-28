FROM node:22-alpine
WORKDIR /app
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev
COPY server/ ./
COPY game/bike-physics.mjs /game/bike-physics.mjs
ENV NODE_ENV=production
EXPOSE 8080
CMD ["node", "index.mjs"]
