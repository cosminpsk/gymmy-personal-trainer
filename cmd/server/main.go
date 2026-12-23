// Command server runs Gymmy: JSON API + embedded PWA in a single binary
// backed by SQLite.
package main

import (
	"context"
	"errors"
	"flag"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"gymmy/internal/api"
	"gymmy/internal/catalog"
	"gymmy/internal/db"
	"gymmy/migrations"
	"gymmy/web"
)

func env(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func main() {
	addr := flag.String("addr", env("ADDR", "127.0.0.1:8090"), "listen address (keep on loopback behind tailscale serve)")
	dbPath := flag.String("db", env("DB_PATH", "data/gymmy.db"), "SQLite database path")
	backup := flag.String("backup", "", "write a consistent snapshot of the database to this path and exit")
	flag.Parse()

	log := slog.New(slog.NewTextHandler(os.Stdout, nil))
	if *backup != "" {
		if err := runBackup(*dbPath, *backup); err != nil {
			log.Error("backup failed", "err", err)
			os.Exit(1)
		}
		log.Info("backup written", "path", *backup)
		return
	}
	if err := run(*addr, *dbPath, log); err != nil {
		log.Error("fatal", "err", err)
		os.Exit(1)
	}
}

// runBackup uses VACUUM INTO, which is safe while the server is running.
func runBackup(dbPath, dest string) error {
	ctx := context.Background()
	sqlDB, err := db.Open(ctx, dbPath)
	if err != nil {
		return err
	}
	defer sqlDB.Close()
	_, err = sqlDB.ExecContext(ctx, "VACUUM INTO ?", dest)
	return err
}

func run(addr, dbPath string, log *slog.Logger) error {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	sqlDB, err := db.Open(ctx, dbPath)
	if err != nil {
		return err
	}
	defer sqlDB.Close()
	if err := db.Migrate(ctx, sqlDB, migrations.FS, migrations.Go...); err != nil {
		return err
	}

	static, err := web.Handler()
	if err != nil {
		return err
	}

	cat, err := catalog.Load()
	if err != nil {
		return err
	}
	apiSrv := api.New(sqlDB, cat, log)
	go apiSrv.RunReminders(ctx)

	mux := http.NewServeMux()
	mux.Handle("/api/", apiSrv.Handler())
	mux.Handle("/", static)

	srv := &http.Server{
		Addr:              addr,
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	errc := make(chan error, 1)
	go func() {
		log.Info("listening", "addr", addr, "db", dbPath)
		errc <- srv.ListenAndServe()
	}()

	select {
	case err := <-errc:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
	case <-ctx.Done():
		log.Info("shutting down")
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := srv.Shutdown(shutdownCtx); err != nil {
			return err
		}
	}
	return nil
}
