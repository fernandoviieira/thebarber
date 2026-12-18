#!/usr/bin/env bash
# Gera o .aab (Play Store) e o .apk (instalação direta) assinados.
# Uso: SIGNING_ENV=C:/Users/Pichau/BarbersPro-android-signing/signing.env ./build-release.sh
# Antes de cada nova versão, aumente versionCode/versionName em app/build.gradle e appVersionCode em twa-manifest.json.
set -euo pipefail
cd "$(dirname "$0")"
: "${SIGNING_ENV:?defina SIGNING_ENV com o caminho do signing.env (fica fora do repositório)}"
set -a; . "$SIGNING_ENV"; set +a
: "${JAVA_HOME:?defina JAVA_HOME (JDK 17)}"
: "${ANDROID_HOME:?defina ANDROID_HOME (Android SDK)}"
export PATH="$(cygpath -u "$JAVA_HOME" 2>/dev/null || echo "$JAVA_HOME")/bin:$PATH"
[ -f local.properties ] || echo "sdk.dir=${ANDROID_HOME//\//}" > local.properties

BT=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
APKSIGNER="$BT/apksigner"; [ -f "$APKSIGNER.bat" ] && APKSIGNER="$APKSIGNER.bat"
VERSION=$(grep -m1 'versionName "' app/build.gradle | sed 's/.*versionName "\(.*\)".*/\1/')
OUT="${OUT_DIR:-$(dirname "$KEYSTORE")/../BarbersPro-android-release}"
mkdir -p "$OUT"

./gradlew --no-daemon bundleRelease assembleRelease

cp app/build/outputs/bundle/release/app-release.aab "$OUT/barberspro-$VERSION.aab"
jarsigner -keystore "$KEYSTORE" -storepass "$STORE_PASSWORD" -keypass "$KEY_PASSWORD" "$OUT/barberspro-$VERSION.aab" "$ALIAS"

"$BT/zipalign" -f -p 4 app/build/outputs/apk/release/app-release-unsigned.apk "$OUT/aligned.apk"
"$APKSIGNER" sign --ks "$KEYSTORE" --ks-key-alias "$ALIAS" \
  --ks-pass env:STORE_PASSWORD --key-pass env:KEY_PASSWORD \
  --out "$OUT/barberspro-$VERSION.apk" "$OUT/aligned.apk"
rm -f "$OUT/aligned.apk"

echo "Pronto: $OUT/barberspro-$VERSION.aab e .apk"
