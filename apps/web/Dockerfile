FROM node:22-alpine AS build
WORKDIR /app
ARG VITE_API_URL=/api/v1
ENV VITE_API_URL=$VITE_API_URL
COPY package.json package-lock.json* pnpm-lock.yaml* ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/eslint-config/package.json packages/eslint-config/package.json
COPY packages/shared-types/package.json packages/shared-types/package.json
COPY packages/shared-validation/package.json packages/shared-validation/package.json
COPY packages/tsconfig/package.json packages/tsconfig/package.json
RUN --mount=type=secret,id=corporate_ca,required=false \
    NODE_EXTRA_CA_CERTS=/run/secrets/corporate_ca \
    npm ci --workspace=@orbe/web --workspace=@orbe/shared-types --workspace=@orbe/shared-validation --include-workspace-root
COPY tsconfig.base.json ./
COPY apps/web apps/web
COPY packages/shared-types packages/shared-types
COPY packages/shared-validation packages/shared-validation
RUN npm run build --workspace=@orbe/web

FROM nginx:1.27-alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
