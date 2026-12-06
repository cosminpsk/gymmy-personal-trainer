#!/bin/sh
# Runs ON THE PI (invoked by `make install-local`). Idempotent.
# $1: directory containing the binary + unit files (default /tmp/gymmy-install)
set -eu
cd "${1:-/tmp/gymmy-install}"

id gymmy >/dev/null 2>&1 || sudo useradd --system --no-create-home \
  --home-dir /var/lib/gymmy --shell /usr/sbin/nologin gymmy

sudo install -m 755 gymmy /usr/local/bin/gymmy
sudo install -m 644 gymmy.service gymmy-backup.service gymmy-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now gymmy.service gymmy-backup.timer
sudo systemctl restart gymmy.service

# Expose on the tailnet over HTTPS (needed for PWA install, wake lock and the
# service worker) as a Tailscale Service: https://gymmy.<tailnet>.ts.net
# `tailscale serve` blocks until HTTPS is enabled for the tailnet, so check first.
SERVICE="${TS_SERVICE:-svc:gymmy}"
PORT=8090
if ! tailscale status --json | grep -A2 '"CertDomains"' | grep -q 'ts.net'; then
  echo
  echo "!! HTTPS certificates are not enabled for this tailnet; skipping 'tailscale serve'."
  echo "   Enable MagicDNS + HTTPS at https://login.tailscale.com/admin/dns, then re-run this script."
elif tailscale status --json --peers=false | grep -q '"Tags": \['; then
  sudo tailscale serve --service="$SERVICE" --https=443 "127.0.0.1:$PORT"
  echo "   If this is a new service, approve it under Services in the admin console,"
  echo "   or auto-approve it with autoApprovers.services for this node's tag."
else
  # Unlike a single-app host, don't take over the node's own name: other apps live here.
  echo "!! This node isn't tagged, so it can't host $SERVICE. Tag it, then re-run this script."
  echo "   Meanwhile the app is reachable on the Pi at http://127.0.0.1:$PORT"
fi

echo
systemctl --no-pager --lines=3 status gymmy.service || true
echo
tailscale serve status
