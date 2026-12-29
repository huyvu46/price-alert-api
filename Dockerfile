# --- Build: có đủ công cụ, chỉ dùng để tạo ra dist ---
FROM node:22-slim AS build
# Prisma cần openssl để chạy migration.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
# Chép file lock trước: chưa đổi thư viện thì Docker dùng lại lớp đã cài.
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci
COPY . .
RUN npm run build

# --- Migrate: chạy một lần trước khi API khởi động rồi thoát ---
FROM build AS migrate
CMD ["npx", "prisma", "migrate", "deploy"]

# --- Runtime: chỉ có code đã build và thư viện cần lúc chạy ---
FROM node:22-slim AS runtime
ENV NODE_ENV=production
# Mã commit, để biết lỗi thuộc bản nào.
ARG RELEASE=dev
ENV RELEASE=$RELEASE
WORKDIR /app
COPY package.json package-lock.json ./
# --ignore-scripts: bỏ qua "prisma generate", vì client đã nằm trong dist.
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /app/dist ./dist
# Không chạy bằng root: có lỗ hổng thì kẻ tấn công cũng ít quyền hơn.
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
