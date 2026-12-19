FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --no-audit
COPY public public
COPY src src
USER node
ENV HOST=0.0.0.0
EXPOSE 3000
CMD ["node", "src/server.js"]
