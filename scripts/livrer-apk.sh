#!/usr/bin/env bash
# Récupère le dernier APK construit par GitHub, le déchiffre et le signe avec la clé stable.
set -euo pipefail
cle=$1; sortie=$2; ici=$(cd "$(dirname "$0")" && pwd); t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
git -C "$ici" fetch -q origin +apk:refs/remotes/origin/apk
read -r version sha < <(git -C "$ici" show origin/apk:version.txt)
git -C "$ici" show origin/apk:posemetre.apk.chiffre > "$t/c"
openssl cms -decrypt -binary -inform DER -in "$t/c" -inkey "$cle/livraison.key" -out "$t/brut.apk"
openssl pkcs12 -in "$cle/posemetre.p12" -passin "file:$cle/mot-de-passe.txt" -nodes -nocerts -out "$t/k.pem"
openssl pkcs12 -in "$cle/posemetre.p12" -passin "file:$cle/mot-de-passe.txt" -nokeys -out "$t/x.pem"
openssl x509 -in "$t/x.pem" -out "$t/c.pem"
mkdir -p "$sortie"
python "$ici/signer-apk.py" "$t/brut.apk" "$sortie/Posemetre-$version.apk" "$t/k.pem" "$t/c.pem"
echo "$sortie/Posemetre-$version.apk (commit ${sha:0:7})"
