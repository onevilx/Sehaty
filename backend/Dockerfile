# ---- Build Stage ----
FROM node:20-slim AS builder
WORKDIR /app
RUN apt-get update -y && apt-get install -y openssl python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx prisma generate && npm run build

# ---- Run Stage ----
FROM node:20-slim
ENV NODE_PATH=/app/dist
RUN apt-get update -y && apt-get install -y openssl procps && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/scripts ./scripts
COPY docker-entrypoint.sh /usr/local/bin/sehaty-entrypoint
EXPOSE 3000
ENTRYPOINT ["sh", "/usr/local/bin/sehaty-entrypoint"]
CMD ["node", "dist/src/main"]
