#!/bin/bash
set -euo pipefail

# Installs the latest release on our server now, instead of waiting for its
# daily update. Set DEPLOY_HOST in .env, see .env.template.
#
# Usage:
#   npm run deploy                     # latest release
#   npm run deploy v5.0.3-nutra.2      # another release, until the next daily update
#   npm run deploy --dry-run           # only show the command

UPDATER="/opt/vps-root/scripts/update_cinny.sh"

cd "$(dirname "${BASH_SOURCE[0]}")/.."

die() {
	echo "Error: $*" >&2
	exit 1
}

DRY_RUN=""
# npm consumes --dry-run itself instead of forwarding it to this script.
if [ "${npm_config_dry_run:-}" = "true" ]; then
	DRY_RUN=1
fi
TAG=""
for arg in "$@"; do
	case "$arg" in
	--dry-run) DRY_RUN=1 ;;
	-*) die "unknown option: $arg" ;;
	*) TAG="$arg" ;;
	esac
done
[[ -z "$TAG" || "$TAG" =~ ^v[0-9]+\.[0-9]+\.[0-9]+(-[A-Za-z0-9.]+)?$ ]] ||
	die "invalid release '$TAG', expected e.g. v5.0.3-nutra.2"

# A DEPLOY_HOST that is already set in the environment wins over .env
if [ -z "${DEPLOY_HOST:-}" ] && [ -f ./.env ]; then
	DEPLOY_HOST=$(
		# shellcheck source=/dev/null
		source ./.env >/dev/null && printf '%s' "${DEPLOY_HOST:-}"
	) || die "could not load .env"
fi
[ -n "${DEPLOY_HOST:-}" ] || die "set DEPLOY_HOST in .env, e.g. DEPLOY_HOST=user@example.com"
[[ "$DEPLOY_HOST" =~ ^[A-Za-z0-9_][A-Za-z0-9._@-]*$ ]] || die "invalid DEPLOY_HOST: '$DEPLOY_HOST'"

COMMAND="sudo bash $UPDATER${TAG:+ $TAG}"
if [ -n "$DRY_RUN" ]; then
	echo "Dry run: would run on $DEPLOY_HOST: $COMMAND"
	exit 0
fi
ssh -t "$DEPLOY_HOST" "$COMMAND"
