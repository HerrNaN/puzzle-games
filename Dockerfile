FROM ghcr.io/jdx/mise:2026.11.3-debian AS build
WORKDIR /app

COPY mise.toml package.json pnpm-lock.yaml ./
RUN mise install && mise run install

COPY . .
RUN mise run build

FROM scratch
COPY --from=build /app/dist/ /
