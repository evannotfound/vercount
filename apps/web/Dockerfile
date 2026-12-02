FROM --platform=$BUILDPLATFORM node:22-alpine AS builder

ARG TARGETARCH

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
ENV NEXT_TELEMETRY_DISABLED=1

RUN corepack enable && corepack prepare pnpm@10.29.3 --activate

WORKDIR /src

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/package.json
COPY packages/core/package.json packages/core/package.json
COPY packages/react/package.json packages/react/package.json

# Build natively, but also install the target's optional binaries (Sharp/libvips).
# Keep this container-only setting out of local development installs.
RUN case "$TARGETARCH" in \
      amd64) cpu=x64 ;; \
      arm64) cpu=arm64 ;; \
      *) echo "Unsupported architecture: $TARGETARCH" >&2; exit 1 ;; \
    esac \
    && printf '\nsupportedArchitectures:\n  os: [linux]\n  cpu: [current, %s]\n  libc: [musl]\n' "$cpu" >> pnpm-workspace.yaml \
    && pnpm install --frozen-lockfile

COPY apps/web apps/web
COPY packages/core packages/core
COPY packages/react packages/react
COPY config/env/build.env config/env/build.env

# The prebuild scripts build core and React before the browser bundle and Next.
RUN set -a && . ./config/env/build.env && set +a && pnpm build

FROM node:22-alpine AS runner

RUN apk add --no-cache ca-certificates
COPY --from=1password/op:2 /usr/local/bin/op /usr/local/bin/op

WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

COPY --from=builder --chown=node:node /src/apps/web/.next/standalone ./
COPY --from=builder --chown=node:node /src/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=node:node /src/apps/web/public ./apps/web/public
COPY --chown=node:node config/env/web.env config/env/web.env

USER node

EXPOSE 3000

CMD ["node", "apps/web/server.js"]
