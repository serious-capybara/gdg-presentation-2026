#!/bin/sh
# Presents the deck full screen in its own Chrome window (no tabs/toolbar), video autoplays WITH sound,
# and the companion's Fullscreen button works (via present-helper.mjs). Quit with Cmd+Q.
# Uses its own Chrome profile so your normal Chrome is untouched. Double-click this file, or: sh present.command
cd "$(dirname "$0")"
PROFILE="$HOME/.devfest-present-chrome"; PORT=9229
# Close a previous presenter window and helper (the profile is locked while it runs).
pkill -f -- "--user-data-dir=$PROFILE" 2>/dev/null; pkill -f present-helper.mjs 2>/dev/null; sleep 1
# --no-first-run: a fresh profile would otherwise open Chrome's welcome screen instead of the deck.
# --remote-debugging-port binds to 127.0.0.1 only; the helper uses it to supply the key press fullscreen needs.
open -na "Google Chrome" --args --user-data-dir="$PROFILE" --no-first-run --no-default-browser-check \
  --autoplay-policy=no-user-gesture-required --remote-debugging-port=$PORT --start-fullscreen --app="http://localhost:8090/"
CDP_PORT=$PORT nohup node present-helper.mjs > "$PROFILE.helper.log" 2>&1 &
