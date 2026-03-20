╔══════════════════════════════════════╗
║     ♠  ROYAL FLUSH CASINO  ♠        ║
║     Multiplayer Casino Game          ║
╚══════════════════════════════════════╝

HOW TO BUILD & INSTALL
══════════════════════

WINDOWS:
  Double-click BUILD_WINDOWS.bat
  → Find installer in dist-exe\Royal Flush Casino Setup.exe

MAC:
  Double-click BUILD_MAC.sh  (or run it in Terminal)
  → Find installer in dist-exe/Royal Flush Casino.dmg

REQUIREMENTS:
  • Node.js  https://nodejs.org  (LTS version)
  • Internet connection for first build only

FEATURES
════════
  🎮 10 Solo Games  — Slots, Roulette, Blackjack, Baccarat,
                       Video Poker, Hi-Lo, Dice, Keno,
                       Coin Flip, Popcorn
  💥 Crash Rooms    — Multiplayer crash with live chat
  🎉 Solo Party     — Play solo games alongside friends
  📡 LAN Mode       — Real-time sync across devices on same WiFi
  🛒 Shop           — $500,000,000,000 ice cream

LAN MULTIPLAYER
════════════════
  All devices must be on the same WiFi network.
  1. One person opens the app → LAN → Host
  2. Everyone else → LAN → Join → enter host's IP
  3. All game data syncs in real time
  Works between Windows and Mac.

  Note: Windows Firewall may ask to allow port 4444.
  Click "Allow" when prompted.

BUILDING WITH GITHUB (RECOMMENDED — no Node.js needed)
═══════════════════════════════════════════════════════
  1. Create a free account at https://github.com
  2. Create a new repository (click + → New repository)
  3. Upload all these files to it (drag & drop in browser)
  4. Go to Actions tab → "Build Installers" → Run workflow
  5. Wait ~5 minutes
  6. Download your installers from the Artifacts section:
       Windows-Installer  →  Royal Flush Casino Setup.exe
       Mac-Installer      →  Royal Flush Casino.dmg
       Linux-AppImage     →  Royal Flush Casino.AppImage

  All three platforms built automatically, for free, in the cloud.
  You never need Node.js installed on your own PC.
