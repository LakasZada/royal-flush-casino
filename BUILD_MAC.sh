#!/bin/bash
echo ""
echo " ♠ Royal Flush Casino - Mac Installer Builder"
echo " ============================================="
echo ""

# Check Node
if ! command -v node &> /dev/null; then
    echo " ERROR: Node.js not found!"
    echo " Download from https://nodejs.org and install it first."
    exit 1
fi

echo " [1/3] Installing dependencies..."
npm install --prefer-offline
if [ $? -ne 0 ]; then echo " ERROR: npm install failed."; exit 1; fi

echo ""
echo " [2/3] Building app..."
npm run dist:mac
if [ $? -ne 0 ]; then echo " ERROR: Build failed."; exit 1; fi

echo ""
echo " [3/3] Done!"
echo ""
echo " Your installer is in the dist-exe folder."
echo " Look for:  Royal Flush Casino.dmg"
echo ""
open dist-exe 2>/dev/null || true
