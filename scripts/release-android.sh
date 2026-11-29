#!/usr/bin/env bash
# Build, publish, and verify the Android release declared in build.gradle.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
gradle_file="$root/android/app/build.gradle"
verify_url="${NODECAL_ANDROID_VERIFY_URL:-http://localhost:3042/api/app/version}"

version_code="$(sed -nE 's/^[[:space:]]*versionCode[[:space:]]+([0-9]+)[[:space:]]*$/\1/p' "$gradle_file")"
version_name="$(sed -nE 's/^[[:space:]]*versionName[[:space:]]+"([^"]+)"[[:space:]]*$/\1/p' "$gradle_file")"
if [[ ! "$version_code" =~ ^[1-9][0-9]*$ || -z "$version_name" ]]; then
  echo "Could not read one Android versionCode and versionName from $gradle_file" >&2
  exit 1
fi

# The shell loads its web code from the server, so an APK released ahead of the deploy
# can call native features the live page doesn't use yet. Forgejo is what deploys —
# GitHub alone isn't enough.
if [[ -z "${NODECAL_ANDROID_SKIP_PUSH_CHECK:-}" ]]; then
  forgejo_url="https://git.gjessing.io/gjessing1/nodecal.git"
  head_sha="$(git -C "$root" rev-parse HEAD)"
  if [[ -n "$(git -C "$root" status --porcelain --untracked-files=no)" ]]; then
    echo "Uncommitted changes: commit and push before releasing the APK" >&2
    exit 1
  fi
  deployed_sha="$(git -C "$root" ls-remote "$forgejo_url" refs/heads/main | cut -f 1)"
  if [[ "$deployed_sha" != "$head_sha" ]]; then
    echo "HEAD $head_sha isn't Forgejo main (${deployed_sha:-unreachable})." >&2
    echo "Push to Forgejo (git push origin main) so it deploys, then release." >&2
    exit 1
  fi
fi

if [[ -z "${NODECAL_ANDROID_APP_DIR:-}" && -d /home/gjessing/docker/productivity/nodecal/config ]]; then
  export NODECAL_ANDROID_APP_DIR=/home/gjessing/docker/productivity/nodecal/config/app
fi

"$root/android/build-apk.sh"
apk="$root/android/app/build/outputs/apk/release/app-release.apk"
"$root/scripts/publish-android.sh" "$apk" "$version_code" "$version_name"

response="$(curl --fail --silent --show-error --header 'Cache-Control: no-cache' "$verify_url")"
read -r published_sha apk_url < <(
  node -e '
    const release = JSON.parse(process.argv[1]);
    const expectedCode = Number(process.argv[2]);
    const expectedName = process.argv[3];
    if (release.versionCode !== expectedCode || release.versionName !== expectedName) {
      console.error(`Live API reports ${release.versionName} (${release.versionCode}), expected ${expectedName} (${expectedCode})`);
      process.exit(1);
    }
    if (typeof release.sha256 !== "string" || typeof release.apkUrl !== "string") process.exit(1);
    process.stdout.write(`${release.sha256} ${release.apkUrl}\n`);
  ' "$response" "$version_code" "$version_name"
)

download_url="$(node -e 'process.stdout.write(new URL(process.argv[1], process.argv[2]).href)' "$apk_url" "$verify_url")"
downloaded_apk="$(mktemp --suffix=.apk)"
trap 'rm -f "$downloaded_apk"' EXIT
curl --fail --silent --show-error --location --header 'Cache-Control: no-cache' --output "$downloaded_apk" "$download_url"
downloaded_sha="$(sha256sum "$downloaded_apk" | cut -d ' ' -f 1)"
if [[ "$downloaded_sha" != "$published_sha" ]]; then
  echo "Downloaded APK checksum does not match the live release metadata" >&2
  exit 1
fi

echo "Verified live Android $version_name ($version_code) at $download_url"
