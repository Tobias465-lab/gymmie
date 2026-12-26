# Gymmie online stellen und installieren

Gymmie läuft unter https://gymmie.t465-lab.workers.dev/ (Cloudflare). Jede Änderung im Repository geht dort automatisch online. Die Schritte unten mit GitHub Pages beschreiben den ersten Weg und werden dafür nicht mehr gebraucht.

Gymmie braucht eine Internetadresse mit https, damit das Handy sie als App installieren kann. Mit GitHub Pages ist das kostenlos. Die Dateien der App sind dann öffentlich sichtbar. Deine Trainingsdaten nicht: Die liegen auf dem Handy und nur dann auch am Server, wenn du die Sicherung im Konto einschaltest oder Werte für Freunde freigibst.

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

Schick einfach die Adresse weiter. Jede Person installiert die App genauso und legt ihr eigenes Profil an. Andere sehen nur, was jemand für Freunde freigibt.

## 4. Sicherung

**Automatisch im Konto:** Profil, **Daten sichern**, **Automatisch im Konto**, dann **Einschalten**. Dafür brauchst du ein Konto (unter Freunde). Gymmie sichert dann von selbst, sobald du etwas einträgst und Internet hast. Am neuen Handy: auf der ersten Seite **Sicherung aus dem Konto holen**, anmelden, **Zurückholen**.

- Ohne Einschalten geht nichts davon an den Server.
- Gesichert wird alles, was du einträgst: Plan, Übungen, Sätze, Notizen, Körperdaten, Schlaf und Essen. Freunde sehen das nicht.
- Die Sicherung ist nicht extra verschlüsselt. Wer das Cloudflare-Konto von Gymmie verwaltet, könnte sie lesen.
- **Ausschalten und löschen** entfernt sie vom Server, auch „Konto löschen“. In den Sicherungen von Cloudflare liegt sie noch bis zu 7 Tage.
- Ohne Passwort und ohne Notfallcode kommt niemand mehr an die Sicherung, auch du nicht.
- Sie ist für ein Handy gedacht. Sichert ein zweites Gerät ins selbe Konto, fragt Gymmie nach, statt etwas zu überschreiben.

**Als Datei:** Profil, **Daten sichern**, dann **Sicherung speichern** legt alles in einer Datei ab. **Sicherung laden** holt sie wieder, auch auf einem neuen Handy. Mach das ohne Sicherung im Konto etwa einmal im Monat: Wer die App oder die Browserdaten löscht, löscht auch das Training.

## Pausenende bei gesperrtem Handy

Profil, **Pausenende melden**, **Einschalten** und die Mitteilungen erlauben. Mit **Testen** kommt nach 10 Sekunden eine Mitteilung. Am iPhone braucht es mind. iOS 16.4, und Gymmie muss vom Home-Bildschirm geöffnet sein. Es braucht Internet. Der Server bekommt dafür nur die Adresse für Mitteilungen an das Handy und die Dauer der Pause. Das gilt nur für das Gerät, auf dem es eingeschaltet ist.

## Dehnen als Tagesziel

Profil, **Dehnen**, **Als Tagesziel einschalten**. Du wählst 3 bis 15 Minuten am Tag und was zu dir passt, zum Beispiel viel am PC oder viel am Handy. Dehnen zählt extra und ändert nichts an Tagesserie und Punkten.

## 5. App oder Grafiken ändern

1. Ersetze die Dateien im Repository über **Add file**, **Upload files** (gleiche Dateinamen).
2. Öffne `sw.js`, erhöh in der ersten Zeile die Zahl bei `VERSION` um 1 und speichere mit **Commit changes**. Ohne diesen Schritt behalten Handys die alte Fassung.
3. Beim nächsten Öffnen bietet Gymmie „Aktualisieren“ an. Die Trainingsdaten bleiben erhalten.
