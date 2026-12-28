#!/usr/bin/env bash
# Generates a local development CA + TLS certificate for LAN devices (e.g. an
# iPhone opening the dev server over HTTPS so getUserMedia is available).
# Re-run whenever your LAN IP changes; the CA is kept so the phone only needs
# to trust it once.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CERT_DIR="${DEV_CERT_DIR:-$ROOT/.cert}"
CA_KEY="$CERT_DIR/dev-ca-key.pem"
CA_CERT="$CERT_DIR/dev-ca.pem"
SRV_KEY="$CERT_DIR/dev-key.pem"
SRV_CERT="$CERT_DIR/dev-cert.pem"

if ! command -v openssl >/dev/null 2>&1; then
  echo "openssl is required to generate the development HTTPS certificate." >&2
  exit 1
fi

mkdir -p "$CERT_DIR"

if [[ ! -f "$CA_KEY" || ! -f "$CA_CERT" ]]; then
  openssl req -x509 -newkey rsa:2048 -sha256 -nodes -days 3650 \
    -subj "/CN=Chirpergram Dev CA" \
    -addext "basicConstraints=critical,CA:TRUE" \
    -addext "keyUsage=critical,keyCertSign,cRLSign" \
    -keyout "$CA_KEY" -out "$CA_CERT" >/dev/null 2>&1
  chmod 600 "$CA_KEY"
  echo "Created local development CA: $CA_CERT"
fi

IPS=("127.0.0.1")
while IFS= read -r ip; do
  [[ -n "$ip" ]] && IPS+=("$ip")
done < <(hostname -I 2>/dev/null | tr ' ' '\n' | grep -E '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$' || true)

SAN="DNS:localhost,DNS:*.local,IP:::1"
for ip in "${IPS[@]}"; do
  SAN+=",IP:${ip}"
done

EXT="$CERT_DIR/dev-cert.ext"
{
  echo "basicConstraints=critical,CA:FALSE"
  echo "keyUsage=critical,digitalSignature,keyEncipherment"
  echo "extendedKeyUsage=serverAuth"
  echo "subjectAltName=$SAN"
} > "$EXT"

openssl req -new -newkey rsa:2048 -sha256 -nodes \
  -subj "/CN=Chirpergram Dev Server" \
  -keyout "$SRV_KEY" -out "$CERT_DIR/dev.csr" >/dev/null 2>&1
chmod 600 "$SRV_KEY"

SERIAL="0x$(openssl rand -hex 16)"
openssl x509 -req -in "$CERT_DIR/dev.csr" -sha256 -days 365 \
  -CA "$CA_CERT" -CAkey "$CA_KEY" -set_serial "$SERIAL" \
  -extfile "$EXT" -out "$SRV_CERT" >/dev/null 2>&1
rm -f "$CERT_DIR/dev.csr"

echo "HTTPS certificate ready for: $SAN"
LAN_IP="$(hostname -I 2>/dev/null | tr ' ' '\n' | grep -E '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$' | grep -v '^127\.' | head -n1 || true)"
if [[ -n "$LAN_IP" ]]; then
  echo
  echo "On iPhone (same Wi-Fi):"
  echo "  1. Open http://${LAN_IP}:5000/__dev/ca.mobileconfig and allow the profile download."
  echo "  2. Settings > General > VPN & Device Management -> install Chirpergram Dev CA."
  echo "  3. Settings > General > About > Certificate Trust Settings -> enable full trust."
  echo "  4. Open https://${LAN_IP}:5443"
  echo
  echo "Other devices can download the CA at http://${LAN_IP}:5000/__dev/ca.crt"
fi
