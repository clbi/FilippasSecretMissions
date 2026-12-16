# 1. En Go-binär med inbäddad React i distroless-container

Appen byggs som en enda statiskt länkad Go-binär som serverar både API och den byggda React-appen via `go:embed`, och körs i `gcr.io/distroless/static:nonroot`. Det ger en härdad och minimal container (inget skal, icke-root, skrivskyddat filsystem) och bara en sak att driftsätta i Proxmox. Alternativet med separat nginx för frontenden förkastades eftersom det dubblar antalet containrar utan att ge något för en så här liten app.
