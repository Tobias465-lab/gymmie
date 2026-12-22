# Gymmie online stellen und installieren

Gymmie läuft unter https://gymmie.t465-lab.workers.dev/ (Cloudflare). Jede Änderung im Repository geht dort automatisch online. Die Schritte unten mit GitHub Pages beschreiben den ersten Weg und werden dafür nicht mehr gebraucht.

Gymmie braucht eine Internetadresse mit https, damit das Handy sie als App installieren kann. Mit GitHub Pages ist das kostenlos. Die Dateien der App sind dann öffentlich sichtbar. Deine Trainingsdaten nicht: Die bleiben auf dem Handy.

## 1. Online stellen (einmalig, am Computer)

1. Entpack `gymmie.zip`.
2. Melde dich auf https://github.com an und öffne https://github.com/new.
3. Repository-Name: `gymmie`. Sichtbarkeit: **Public**. Dann **Create repository**.
4. Klick auf der neuen Seite auf **uploading an existing file**.
5. Öffne den entpackten Ordner `gymmie`, markier **alle Dateien darin** und zieh sie ins Browserfenster. Nicht den Ordner selbst ziehen: `index.html` muss ganz oben liegen.
6. Klick auf **Commit changes**.
7. Öffne im Repository **Settings**, dann links **Pages**.
8. Bei **Source** „Deploy from a branch“ wählen, bei **Branch** `main` und `/ (root)`, dann **Save**.
9. Warte ein paar Minuten (laut GitHub bis zu 10). Die Adresse ist `https://DEIN-GITHUB-NAME.github.io/gymmie/`.

## 2. Am Handy installieren

**iPhone**
1. Öffne die Adresse in **Safari**.
2. Tippe auf **Teilen**, dann auf **Zum Home-Bildschirm**. Je nach iOS-Version steckt Teilen im Menü der Adressleiste und der Punkt unter „Mehr anzeigen“.
3. Tippe auf **Hinzufügen**.

**Android**
1. Öffne die Adresse in **Chrome**.
2. Tippe auf die drei Punkte, dann auf **Zum Startbildschirm hinzufügen** oder **Installieren**.

Öffne Gymmie danach einmal mit Internet über das neue Symbol. Ab dann läuft die App auch offline. Leg dein Profil erst in der installierten App an.

## 3. Andere mitmachen lassen

Schick einfach die Adresse weiter. Jede Person installiert die App genauso und legt ihr eigenes Profil an. Niemand sieht die Daten der anderen.

## 4. Sicherung

Profil, **Daten sichern**, dann **Sicherung speichern** legt alles in einer Datei ab. **Sicherung laden** holt sie wieder, auch auf einem neuen Handy. Mach das etwa einmal im Monat: Wer die App oder die Browserdaten löscht, löscht auch das Training.

## 5. App oder Grafiken ändern

1. Ersetze die Dateien im Repository über **Add file**, **Upload files** (gleiche Dateinamen).
2. Öffne `sw.js`, erhöh in der ersten Zeile die Zahl bei `VERSION` um 1 und speichere mit **Commit changes**. Ohne diesen Schritt behalten Handys die alte Fassung.
3. Beim nächsten Öffnen bietet Gymmie „Aktualisieren“ an. Die Trainingsdaten bleiben erhalten.
