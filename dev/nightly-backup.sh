#!/bin/zsh
# Nightly read-only backup, started by launchd (~/Library/LaunchAgents/com.countit.nightly-backup.plist)
# every day at 21:00, or when the Mac wakes if it was asleep then. Log: backups/auto/backup.log
cd "$(dirname "$0")/.." || exit 1
mkdir -p backups/auto
{
  echo "=== $(date '+%Y-%m-%d %H:%M:%S')"
  /usr/local/bin/node --env-file=.env dev/backup.js --auto
  echo "exit $?"
} >> backups/auto/backup.log 2>&1
