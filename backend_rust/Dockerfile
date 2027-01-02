# Multi-stage build for ultra-small, high-performance Rust container
FROM rust:1.100-slim-bookworm AS builder
RUN apt-get update && apt-get install -y --no-install-recommends pkg-config libssl-dev cmake make g++ && rm -rf /var/lib/apt/lists/*

WORKDIR /usr/src/app
COPY . .

RUN cargo build --release --locked

# Final runtime image: scratch/slim with minimal footprint (<30MB image)
FROM debian:bookworm-slim

RUN apt-get update && apt-get install -y ca-certificates libsqlite3-0 libssl3 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY --from=builder /usr/src/app/target/release/backend_rust /app/backend_rust

ENV PORT=8000
EXPOSE 8000

CMD ["/app/backend_rust"]
