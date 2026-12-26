# MAA TARA TRADER — Windows `.exe` Installer

Is folder se aap **alag Windows `.exe` installer** (`MAA-TARA-TRADER-Setup-1.0.0.exe` aur `MAA-TARA-TRADER-Portable-1.0.0.exe`) bana sakte hain.

## Option 1: Bina PC setup ke (GitHub Actions — sabse aasaan)
1. Is project ko AI Studio ke **GitHub** button se apne GitHub repo me push karein.
2. GitHub repo me **Actions** tab kholein → **Build Windows EXE Installer** workflow run hone dein (ya **Run workflow** dabayein).
3. Complete hone par **Artifacts** se `MAA-TARA-TRADER-Windows-EXE` download aur unzip karein.
4. `MAA-TARA-TRADER-Setup-1.0.0.exe` double-click karke Windows par install kar lein (Desktop + Start Menu shortcut ban jayega).

## Option 2: Seedha Apne Windows PC par
1. Apne Windows PC par **Node.js LTS** (https://nodejs.org) install karein.
2. Project zip extract karke `desktop\build-windows.bat` par double-click karein.
3. Kuch hi minute me `desktop\release\` folder apne-aap khul jayega jahan dono `.exe` files milengi.

## Data & Offline
- Desktop app poori tarah offline (`app://maa-tara/`) chalta hai.
- Saare trades, bills, cash entries aur PDF/photo invoice copies Windows PC par permanently save rehti hain (bina kisi login ke).
