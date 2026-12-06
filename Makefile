-include local.mk  # machine-specific overrides (git-ignored)
BIN     := gymmy
LDFLAGS := -trimpath -ldflags="-s -w"

.PHONY: help web build dev-api dev-web check test install-local deploy-local logs backup clean icons

help: ## list targets
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  %-13s %s\n", $$1, $$2}'

web: ## build the frontend into web/dist
	cd web && pnpm install --frozen-lockfile && pnpm build

build: web ## build for this machine -> bin/
	go build $(LDFLAGS) -o bin/$(BIN) ./cmd/server

dev-api: ## run API on :8090 with a dev database
	DB_PATH=data/dev.db ADDR=127.0.0.1:8090 go run ./cmd/server

dev-web: ## vite dev server with HMR, proxies /api to :8090
	cd web && pnpm dev

check: ## vet + type-check
	go vet ./...
	cd web && pnpm check

test: ## run all unit tests (Go + frontend)
	go test ./...
	cd web && pnpm test

icons: ## regenerate PWA icons from web/public/icon.svg
	cd web && pnpm icons

install-local: build ## first-time install on THIS machine: user, systemd, backups, tailscale serve
	rm -rf /tmp/$(BIN)-install && mkdir -p /tmp/$(BIN)-install
	cp bin/$(BIN) deploy/*.service deploy/*.timer /tmp/$(BIN)-install/
	sh deploy/install.sh /tmp/$(BIN)-install

deploy-local: build ## rebuild + restart on THIS machine
	sudo install -m 755 bin/$(BIN) /usr/local/bin/$(BIN)
	sudo systemctl restart $(BIN)
	@sleep 1; systemctl is-active $(BIN)

logs: ## follow server logs
	journalctl -u $(BIN) -f

backup: ## snapshot the live DB into ./backups
	mkdir -p backups
	sudo -u $(BIN) /usr/local/bin/$(BIN) -db /var/lib/$(BIN)/$(BIN).db -backup /var/lib/$(BIN)/pull.db >/dev/null
	sudo cat /var/lib/$(BIN)/pull.db > backups/$(BIN)-$$(date +%F-%H%M).db && sudo rm /var/lib/$(BIN)/pull.db

clean:
	rm -rf bin web/dist/assets web/dist/*.* data/dev.db*
