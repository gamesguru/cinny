#!/bin/bash
set -euo pipefail

# Builds the committed state of dev and publishes it as a release on our forge.
# Our servers install the latest release once a day.
#
# The version is built from the latest upstream tag at the merge-base with
# upstream and the next free -nutra.N suffix based on existing tags. Setting
# DEPLOY_VERSION_INTERNAL in .env overrides the suffix; an explicit version
# argument overrides the whole version.
#
# Usage:
#   npm run release                    # v5.0.3-nutra.2 exists -> v5.0.3-nutra.3
#   npm run release 5.0.4-nutra.1      # explicit version
#   npm run release --dry-run          # only build, change and publish nothing
#   npm run release -- --dry-run       # equivalent

LOGIN="git.nutra.tk"
REPO="wombat-foundation/cinny"
REMOTE="helio"
BRANCH="dev"
UPSTREAM="origin"
UPSTREAM_BRANCH="dev"

cd "$(dirname "${BASH_SOURCE[0]}")/.."

die() {
	echo "Error: $*" >&2
	exit 1
}

DRY_RUN=""
# npm consumes --dry-run itself instead of forwarding it to this script.
if [ "${npm_config_dry_run:-}" = "true" ]; then
	DRY_RUN=1
	unset npm_config_dry_run
fi
VERSION=""
for arg in "$@"; do
	case "$arg" in
	--dry-run) DRY_RUN=1 ;;
	-*) die "unknown option: $arg" ;;
	"") die "version cannot be empty" ;;
	*) VERSION="$arg" ;;
	esac
done

DEPLOY_VERSION_INTERNAL=""
if [ -z "$VERSION" ] && [ -f ./.env ]; then
	# Use a subshell, so that .env can't change the variables of this script
	DEPLOY_VERSION_INTERNAL=$(
		unset DEPLOY_VERSION_INTERNAL
		# shellcheck source=/dev/null
		source ./.env >/dev/null && printf '%s' "${DEPLOY_VERSION_INTERNAL:-}"
	) || die "could not load .env"
	if [ -n "$DEPLOY_VERSION_INTERNAL" ]; then
		[[ "$DEPLOY_VERSION_INTERNAL" =~ ^nutra\.[1-9][0-9]*$ ]] ||
			die "invalid DEPLOY_VERSION_INTERNAL in .env: '$DEPLOY_VERSION_INTERNAL', expected e.g. nutra.3"
	fi
fi

command -v tea >/dev/null || die "tea is not installed"
[ "$(git branch --show-current)" == "$BRANCH" ] || die "switch to $BRANCH first"
[ -z "$(git status --porcelain)" ] || echo "Note: uncommitted changes are not released."
git fetch --quiet --tags "$REMOTE"
git fetch --quiet --tags "$UPSTREAM"
git merge-base --is-ancestor "$REMOTE/$BRANCH" HEAD || die "pull $REMOTE/$BRANCH first"

if [ -z "$VERSION" ]; then
	MERGE_BASE=$(git merge-base HEAD "$UPSTREAM/$UPSTREAM_BRANCH") ||
		die "no common ancestor with $UPSTREAM/$UPSTREAM_BRANCH"
	DEPLOY_VERSION_BASE=$(git describe --tags --abbrev=0 "$MERGE_BASE") ||
		die "no upstream tag found at merge-base $MERGE_BASE"
	DEPLOY_VERSION_BASE="${DEPLOY_VERSION_BASE#v}"
	if [ -z "$DEPLOY_VERSION_INTERNAL" ]; then
		NEXT_INTERNAL=1
		prefix="v${DEPLOY_VERSION_BASE}-nutra."
		while IFS= read -r existing; do
			[ -n "$existing" ] || continue
			suffix="${existing#"$prefix"}"
			if [[ "$suffix" =~ ^[1-9][0-9]*$ ]] && ((suffix >= NEXT_INTERNAL)); then
				NEXT_INTERNAL=$((suffix + 1))
			fi
		done < <(git tag --list "${prefix}*")
		DEPLOY_VERSION_INTERNAL="nutra.$NEXT_INTERNAL"
	fi
	VERSION="${DEPLOY_VERSION_BASE}-${DEPLOY_VERSION_INTERNAL}"
fi
VERSION="${VERSION#v}"
TAG="v$VERSION"
# The updater on the server accepts the same format
[[ "$TAG" =~ ^v[0-9]+\.[0-9]+\.[0-9]+(-[A-Za-z0-9.]+)?$ ]] || die "invalid version: $VERSION"
! git rev-parse --quiet --verify "refs/tags/$TAG" >/dev/null ||
	die "$TAG already exists; if a previous push failed, check 'git ls-remote $REMOTE refs/tags/$TAG' before retrying"

LAST_TAG=$(git describe --tags --abbrev=0)
NOTES=$(git log --no-merges --reverse --format='- %s' "$LAST_TAG..HEAD")
[ -n "$NOTES" ] || die "nothing new since $LAST_TAG"

echo "Releasing $TAG. Changes since $LAST_TAG:"
echo "$NOTES"

# Build in a separate worktree, so that this checkout can't affect the release
WORK_DIR=$(mktemp -d)
trap 'git worktree remove --force "$WORK_DIR/cinny" 2>/dev/null || true' EXIT
git worktree add --quiet --detach "$WORK_DIR/cinny" "$BRANCH"

TARBALL="$WORK_DIR/cinny-$TAG.tar.gz"
(
	cd "$WORK_DIR/cinny"
	HUSKY=0 npm ci --prefer-offline --no-audit --no-fund
	npm run bump "$VERSION"
	npm run build
	[ -s dist/index.html ] || die "the build has no index.html"
	tar -czf "$TARBALL" dist
)

if [ -n "$DRY_RUN" ]; then
	echo "Dry run: built $TARBALL, published nothing."
	exit 0
fi

(
	cd "$WORK_DIR/cinny"
	git commit --quiet --all --message "chore: set version to $TAG"
	git tag --annotate "$TAG" --message "Cinny $TAG" --message "$NOTES"
	if ! git push --atomic "$REMOTE" "HEAD:refs/heads/$BRANCH" "refs/tags/$TAG"; then
		echo "Error: push failed for $TAG; keeping the local tag." >&2
		echo "Check whether the push landed: git ls-remote $REMOTE refs/tags/$TAG" >&2
		echo "  listed: the push worked; run 'git pull $REMOTE $BRANCH', then create the release by hand from $TARBALL" >&2
		echo "  empty: the push failed; run 'git tag -d $TAG', then release again" >&2
		echo "  error: cannot tell yet; retry the ls-remote check later" >&2
		exit 1
	fi
)
git merge --quiet --ff-only "$TAG" || echo "Note: run 'git pull' to get the version commit."

if ! tea releases create --login "$LOGIN" --repo "$REPO" --tag "$TAG" \
	--title "Cinny $TAG" --note "$NOTES" --asset "$TARBALL"; then
	die "$TAG was pushed but not released. Create the release by hand with $TARBALL"
fi
echo "Published $TAG."
