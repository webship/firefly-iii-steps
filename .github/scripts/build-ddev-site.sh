#!/usr/bin/env bash
# Builds the site the suite runs against: the open-source personal finance
# manager at a pinned release, from its release source through Composer
# (`ddev composer create-project`), in a DDEV project of type php (DDEV has no
# project type of its own for it) with the public docroot, on the project's
# MariaDB, in production mode. Then its own database steps (migrations, the
# upgrade and correction commands, the API keys), and the made-up starting data
# of this pack (site/tools/webship-test-setup.php, the application's own
# classes): for each account below an everyday account with an opening balance,
# a savings account and the cash wallet (what the welcome form of a new account
# makes), and the euro as its currency. Mail goes to the project's mail catcher.
#
# Settings (environment variables, all optional):
#   PROJECT_NAME       the DDEV project name                      (default fireflysteps)
#   SITE_DIR           the project folder                         (default a new temporary folder)
#   PHP_VERSION        the PHP of the web container               (default 8.5)
#   APP_VERSION        the release of the application             (default 6.7.22)
#   ACCOUNT_PASSWORD   the password of the accounts below         (default the workspace's shared test password)
#   NO_ACCOUNTS        1: make no account (the first one is then signed up through the site's own form:
#                      the @first-run feature), then ACCOUNTS_ONLY=1 makes the others
#   ACCOUNTS_ONLY      1: build nothing, make the accounts of the site in SITE_DIR (again) and their starting data
#   COUNTS_ONLY        1: build nothing, print what the site holds, to compare runs
#   TIDY_ONLY          1: build nothing, remove what a stopped run left behind (names that start with "Webship test")
#   MEMORY_LIMIT       the memory cap of each container           (default 1g; "" for none)
#   START_LOCK         a lock file: `ddev start` runs under `flock -x` on it (machines with several builds at once)
#
# The accounts are configuration: this script creates them and cucumber.js names
# them; the features never create or delete users (the @first-run feature signs
# up the first one on a site that has none, as its owner does).
#   administrator  administrator@example.com  the owner of the site (its first account; the site's admin pages)
#   member         member@example.com         an account without the owner's rights
#
# Only the open-source release is installed: no paid service, no sign-in to any
# service, no bank connection. Every amount and name is made up.
set -euo pipefail

PROJECT_NAME="${PROJECT_NAME:-fireflysteps}"
PHP_VERSION="${PHP_VERSION:-8.5}"
APP_VERSION="${APP_VERSION:-6.7.22}"
MEMORY_LIMIT="${MEMORY_LIMIT-1g}"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SITE_DIR="${SITE_DIR:-$(mktemp -d)}"
# The site refuses passwords shorter than 16 characters: the workspace's shared test password, twice over.
DEFAULT_PASSWORD='dD.123123ddd.123123'

# The password goes to the container in a file only its owner reads, never on a
# command line; the file is removed right after.
setup_tool() {
  cp "$REPO_DIR/site/tools/webship-test-setup.php" app-tools-webship-test-setup.php
  (umask 077; printf '%s\n' "${ACCOUNT_PASSWORD:-$DEFAULT_PASSWORD}" > .webship-test-password)
  local status=0
  ddev exec "WEBSHIP_TEST_PASSWORD_FILE=.webship-test-password php app-tools-webship-test-setup.php $1" < /dev/null || status=$?
  rm -f .webship-test-password app-tools-webship-test-setup.php
  return "$status"
}

mkdir -p "$SITE_DIR"
cd "$SITE_DIR"

if [ "${ACCOUNTS_ONLY:-}" = "1" ]; then setup_tool users; exit 0; fi
if [ "${COUNTS_ONLY:-}" = "1" ]; then setup_tool counts; exit 0; fi
if [ "${TIDY_ONLY:-}" = "1" ]; then setup_tool tidy; exit 0; fi

# Node.js 24, the line of the Webship Workspace (the site itself needs none: its
# pages come built in the release).
ddev config --project-type=php --docroot=public --project-name="$PROJECT_NAME" --php-version="$PHP_VERSION" --nodejs-version=24 --webserver-type=nginx-fpm
if [ -n "$MEMORY_LIMIT" ]; then
  cat > .ddev/docker-compose.memory.yaml <<YAML
# The memory cap of the containers of this project.
services:
  web:
    mem_limit: ${MEMORY_LIMIT}
  db:
    mem_limit: ${MEMORY_LIMIT}
YAML
fi
if [ -n "${START_LOCK:-}" ]; then
  flock -x "$START_LOCK" ddev start -y < /dev/null
else
  ddev start -y < /dev/null
fi
SITE_URL="$(ddev describe -j | python3 -c "import json,sys; print(json.load(sys.stdin)['raw']['primary_url'])")"

# The release source, through Composer, without its development packages. Its
# own scripts copy .env.example to .env and make the application key.
ddev composer create-project "grumpydictator/firefly-iii:${APP_VERSION}" --no-dev --prefer-dist --no-interaction < /dev/null

# The built pages of the newer layout (public/build) ship only in the release
# archive, not in the source: take that folder from the archive of the same
# release, checked against its published checksum.
ddev exec "cd /tmp && curl -fsSL --retry 3 -o release.tgz https://github.com/firefly-iii/firefly-iii/releases/download/v${APP_VERSION}/FireflyIII-v${APP_VERSION}.tar.gz \
  && curl -fsSL --retry 3 https://github.com/firefly-iii/firefly-iii/releases/download/v${APP_VERSION}/FireflyIII-v${APP_VERSION}.tar.gz.sha256 | awk '{print \$1\"  release.tgz\"}' | sha256sum -c --quiet - \
  && tar xzf release.tgz -C /var/www/html ./public/build && rm release.tgz" < /dev/null

# The settings: production, the address of the site behind the project's router,
# the database of the project, UTC, mail to the project's mail catcher, no
# version checks and no outside exchange rates.
set_env() {
  ddev exec "if grep -q '^$1=' .env; then sed -i 's#^$1=.*#$1=$2#' .env; else echo '$1=$2' >> .env; fi" < /dev/null
}
set_env APP_ENV production
set_env APP_DEBUG false
set_env APP_URL "$SITE_URL"
set_env SITE_OWNER administrator@example.com
set_env TRUSTED_PROXIES '**'
set_env TZ UTC
set_env DB_HOST db
set_env DB_DATABASE db
set_env DB_USERNAME db
set_env DB_PASSWORD db
set_env MAIL_MAILER smtp
set_env MAIL_HOST localhost
set_env MAIL_PORT 1025
set_env MAIL_FROM noreply@example.com
set_env ENABLE_EXTERNAL_RATES false
set_env ENABLE_EXCHANGE_RATES false
set_env APP_LOG_LEVEL notice
# The release's own script makes the key only when asked twice in production: make it here.
ddev exec "php artisan key:generate --force --no-interaction" < /dev/null > /dev/null

# The database: migrations and seeds, then the release's own upgrade and
# correction steps, and the keys of its API.
ddev exec "php artisan migrate --seed --force --no-interaction && php artisan firefly-iii:upgrade-database && php artisan firefly-iii:correct-database && php artisan firefly-iii:report-integrity && php artisan firefly-iii:laravel-passport-keys" < /dev/null > /dev/null

if [ "${NO_ACCOUNTS:-}" != "1" ]; then
  setup_tool users
fi

if [ -n "${GITHUB_ENV:-}" ]; then
  echo "LAUNCH_URL=$SITE_URL" >> "$GITHUB_ENV"
fi
echo "Built release ${APP_VERSION} at $SITE_URL"
