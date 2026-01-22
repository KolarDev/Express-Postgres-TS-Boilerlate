# --- Stage 1: Build ---
FROM node:20-alpine AS builder

# Install necessary libraries for Prisma on Alpine
RUN apk add --no-cache libc6-compat

WORKDIR /app

ARG DATABASE_URL
ENV DATABASE_URL=$DATABASE_URL

COPY package*.json ./
COPY prisma ./prisma/

# Install ALL dependencies (including devDeps for the build)
RUN npm install

COPY . .

# Generate Prisma Client and build TypeScript
RUN npx prisma generate
RUN npm run build

# --- Stage 2: Run ---
FROM node:20-alpine

# Again, ensure the library is present in the final image
RUN apk add --no-cache libc6-compat

WORKDIR /app

# Copy the build artifacts and the Prisma folder
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/prisma ./prisma

# Tell Node we are in production
ENV NODE_ENV=production

EXPOSE 3030

# Use the compiled dist folder
CMD ["node", "dist/server.js"]