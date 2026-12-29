FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# chmod: nginx chạy bằng user riêng, phải đọc được mọi file.
RUN npm run build && chmod -R a+rX dist

# nginx vừa phục vụ file tĩnh, vừa chuyển /api sang backend.
FROM nginx:1.29-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
