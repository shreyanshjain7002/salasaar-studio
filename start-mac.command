#!/bin/bash
# Double-click to run the SALASAR Studio site on this computer.
cd "$(dirname "$0")/frontend" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null; then
  echo "Node.js is not installed. Opening the download page: install the LTS version, then double-click this file again."
  open https://nodejs.org/en/download
  read -r -p "Press Enter to close."
  exit 1
fi
if [ ! -d node_modules ]; then
  echo "First run: installing. This happens only once."
  npm install || { read -r -p "Install failed. Check your internet connection. Press Enter to close."; exit 1; }
fi
echo "Preparing the site, about 10 seconds..."
npm run build || { read -r -p "Build failed. Send a photo of this window. Press Enter to close."; exit 1; }
npm run preview -- --port 5173 --open
