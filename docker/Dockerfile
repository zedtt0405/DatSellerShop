# syntax=docker/dockerfile:1
FROM maven:3.9-eclipse-temurin-21 AS java-build
WORKDIR /src
COPY backend/DatShop/pom.xml .
COPY backend/DatShop/src/main ./src/main
RUN --mount=type=cache,target=/root/.m2 mvn -B -DskipTests package

FROM eclipse-temurin:21-jre-jammy AS backend
RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=java-build /src/target/*.jar /app/shop.jar
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["java","-jar","/app/shop.jar"]

FROM node:22-bookworm-slim AS ai
WORKDIR /app
COPY ai-service/package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev
COPY ai-service/server.mjs .
USER node
EXPOSE 3456
CMD ["node","server.mjs"]

FROM node:22-bookworm-slim AS web-build
WORKDIR /web
COPY frontend/package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY frontend/ ./
RUN npm run build

FROM nginx:1.28-alpine AS frontend
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=web-build /web/dist/ /usr/share/nginx/html/
RUN nginx -t
EXPOSE 80

# Only import the catalog. Sample orders and reviews require users from a different dataset.
FROM busybox:1.37 AS catalog
COPY database/04_seed_full_data.sql /seed.sql
RUN grep -q '^-- 11\. Sample Completed Orders' /seed.sql && \
    sed '/^-- 11\. Sample Completed Orders/,$d' /seed.sql > /04_catalog.sql && \
    grep -q '^INSERT INTO product_variants' /04_catalog.sql

FROM mysql:8.4 AS database
COPY database/0[0-3]_*.sql /docker-entrypoint-initdb.d/
COPY --from=catalog /04_catalog.sql /docker-entrypoint-initdb.d/
