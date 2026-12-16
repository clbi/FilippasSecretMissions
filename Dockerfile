# Härdad, minimal image: statisk Go-binär med inbäddad React-app i distroless (inget skal, icke-root).

# Basimagerna hämtas från ECR:s spegel av Docker Hubs officiella imager (ingen hastighetsgräns i CI).
FROM public.ecr.aws/docker/library/node:22-alpine AS web
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY api /src/api
COPY web ./
RUN npm run build

FROM public.ecr.aws/docker/library/golang:1.26.12-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
COPY --from=web /src/web/dist ./web/dist
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/fsm ./cmd/fsm

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /out/fsm /fsm
USER nonroot:nonroot
EXPOSE 8080
ENV FSM_ADDR=:8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD ["/fsm", "healthcheck"]
ENTRYPOINT ["/fsm"]
CMD ["serve"]
