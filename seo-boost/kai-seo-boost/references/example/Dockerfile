# open-union-kl-landing — Angular 21 SSR (deploy-guide §6.4)
FROM --platform=$BUILDPLATFORM node:22-alpine AS build
WORKDIR /src
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build          # dist/open-union-kl-landing/{browser,server}

FROM node:22-alpine
WORKDIR /app
COPY --from=build /src/dist ./dist
# 소셜 미리보기 이미지(og-image.ts)의 글꼴·로고·배경 사진·resvg wasm — server.mjs 가 ../../../og-assets 로 읽는다
COPY --from=build /src/og-assets ./og-assets
ENV PORT=4000 NODE_ENV=production
EXPOSE 4000
# ⚠️ dist 폴더명은 Angular 프로젝트명(open-union-kl-landing) — 앱 이름(openunionkl-landing)과 다르다
CMD ["node", "dist/open-union-kl-landing/server/server.mjs"]
