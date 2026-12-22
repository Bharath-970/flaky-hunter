#!/bin/zsh
export PATH=$HOME/.local/bin:/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin
cd /Users/bharath/flaky-hunter
export NODE_ENV=development
LOG="runs/console-$(date -u +%Y%m%dT%H%M%SZ).log"
export CONSOLE_LOG="$LOG"
exec /usr/bin/caffeinate -dimsu /usr/local/bin/node agents/overnight.mjs >> "$LOG" 2>&1
