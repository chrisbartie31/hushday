#!/bin/sh
# Starts the dashboard on Mac or Linux and opens it in your browser.
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null || { echo "Install Node.js first: https://nodejs.org"; exit 1; }
(sleep 1; if command -v open >/dev/null; then open http://localhost:2027; elif command -v xdg-open >/dev/null; then xdg-open http://localhost:2027; fi) >/dev/null 2>&1 &
exec node server.js
