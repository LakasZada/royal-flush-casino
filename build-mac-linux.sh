#!/bin/bash
echo ""
echo " ============================================"
echo "   Royal Flush Casino - Mac/Linux Builder"
echo " ============================================"
echo ""

if ! command -v node &> /dev/null; then
  echo " ERROR: Node.js not found!"
  echo " Download from https://nodejs.org (LTS version)"
  exit 1
fi

echo " [1/3] Installing dependencies..."
npm install || { echo "npm install failed"; exit 1; }

echo ""
echo " [2/3] Building app..."
npm run build || { echo "Build failed"; exit 1; }

echo ""
echo " [3/3] Packaging..."
if [[ "$OSTYPE" == "darwin"* ]]; then
  npm run dist:mac || { echo "Packaging failed"; exit 1; }
else
  npm run dist:linux || { echo "Packaging failed"; exit 1; }
fi

echo ""
echo " ============================================"
echo "   SUCCESS! Your app is in dist-exe/"
echo " ============================================"
echo ""
