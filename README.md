# Sticky Web Flasher

Browser-Flasher und serieller Monitor für das Seeed reTerminal Sticky. Ein
Cloudflare Worker verbindet die geöffnete Browserseite über MCP mit persönlichen
Copilot-Cloud-Sitzungen. Der interne Sticky-Launcher ist ein anderes Projekt.

**Flasher öffnen:** [sticky-web-flasher.marco-maass.workers.dev](https://sticky-web-flasher.marco-maass.workers.dev/)

**Status:** Prototyp. Der serielle Monitor und die freigegebene Ausgabe in einer
Copilot-Cloud-Sitzung wurden laut Nutzer mit einem Sticky mit SSD1677 getestet.
Ein Flash-Vorgang auf echter Hardware wurde noch nicht getestet. Vor dem Flashen wichtige Daten sichern:
vollständige Images können Firmware, Partitionen und gespeicherte Daten ersetzen.

## Bedienung

HTTPS und ein Browser mit Web Serial sind erforderlich, beispielsweise
Desktop-Chrome oder Edge. USB-Treiber müssen gegebenenfalls installiert werden.
Sticky per Datenkabel verbinden, Seite öffnen und **Sticky verbinden** wählen.
Die serielle Konsole verwendet zunächst 115200 Baud; ihre Ausgabe kann
vertrauliche Informationen enthalten. Beim Öffnen oder Flashen kann das Gerät
zurückgesetzt werden.

**Releases laden** zeigt nur freigegebene `.bin`-Assets aus öffentlichen
Repositories von `Knipsknirps`, einschließlich Vorabversionen. Images müssen
exakt nach Release, Name, Größe und SHA-256 freigegeben sein. Freigegeben
sind `crossplay-backgammon/v0.1.0/firmware-sticky-full.bin`,
`Sticky-Zork/v0.2.0/sticky-zork-standalone.bin`,
`Sticky-Zork/v0.2.1/sticky-zork-standalone.bin` und
`Sticky-Backgammon/v0.2.0/sticky_backgammon.bin`, jeweils bei `0x0`. Die
Vorabversionen wurden laut Nutzer auf SSD1677-Hardware getestet; SSD2677 ist
nicht getestet. Nicht freigegebene Images werden nicht angezeigt und bleiben
gesperrt. Die Liste der
Freigaben liegt in `worker/firmware.js`. Erweiterungen benötigen eine überprüfbare
Quelle für Gerät, Image-Art und Offset. Niemals einen Offset aus einem Dateinamen
ableiten. Der Browser prüft vor dem Flashen Größe, SHA-256, Chipfamilie und
32-MB-Flash. Das identifiziert ein Sticky nicht eindeutig: Das richtige
USB-Gerät muss selbst ausgewählt werden.

Jeder Flash-Vorgang muss im Browser bestätigt werden. Bei Bedarf Gerät manuell in
den Download-Modus versetzen. Kein eFuse-, Secure-Boot- oder
Flash-Verschlüsselungs-Management ist implementiert.

## Cloudflare-Bereitstellung

1. Cloudflare Workers für den Account aktivieren. In **Workers & Pages** das
   GitHub-Repository verbinden; den Worker `sticky-web-flasher` nennen. Für die
   Build-Einstellungen `npm run build` und als Deploy-Befehl `npx wrangler deploy`
   verwenden. Die [Cloudflare-Anleitung](https://developers.cloudflare.com/workers/ci-cd/builds/)
   beschreibt den Ablauf. Das Projekt verwendet einen Durable Object.
2. Zwei voneinander unabhängige, lange zufällige Schlüssel in einem
   Passwortmanager erzeugen. In den Worker-Einstellungen als **Secrets**
   `BROWSER_TOKEN` und `MCP_TOKEN` speichern. Mindestens 32 Zeichen sind
   erforderlich; empfohlen sind jeweils 32 zufällige Bytes. Nicht im Repository,
   in der URL oder in Chats ablegen. Vor dem Setzen der Secrets verweigern beide
   geschützten Schnittstellen jeden Zugriff.
3. Die Worker-URL im Browser öffnen und unter **Cloud-Verbindung** den
   Browser-Schlüssel eingeben. Er bleibt nur im Speicher des geöffneten Tabs.
   Den seriellen Output ausdrücklich für diese Sitzung freigeben, wenn Copilot
   ihn lesen darf. Die Seite muss geöffnet und das Gerät verbunden bleiben.
4. Unter [Copilot Customize](https://github.com/copilot) einen persönlichen
   HTTP-MCP-Server mit der URL `https://<worker-domain>/mcp` hinzufügen.
   Das persönliche MCP-Secret `COPILOT_MCP_STICKY_AUTH` enthält `Bearer `
   gefolgt vom **MCP**-Schlüssel; der Header `Authorization` verweist auf
   `$COPILOT_MCP_STICKY_AUTH`. Das Secret nicht mit dem Browser-Schlüssel
   verwechseln. Die [GitHub-Anleitung](https://docs.github.com/en/copilot/concepts/customizations/mcp?tool=webui)
   beschreibt persönliche Server und Organisationsfreigaben.

Das MCP bietet `list_firmware`, `device_status`, `read_serial`, `request_flash`
und `flash_status`. Eine Flash-Anfrage startet nichts unmittelbar; sie muss im
richtigen Browser-Tab einzeln bestätigt werden und verfällt. Eine getrennte
Sitzung wird nicht automatisch fortgesetzt. Den Schlüsselnamen und die
Anmeldekonfiguration bei Bedarf nach den aktuellen GitHub-/Cloudflare-Oberflächen
anpassen.

**Sicherheit:** Die Cloud-Brücke ist nur für eine Sitzung gedacht. Schlüssel sind
vollwertige Zugangsdaten: getrennt aufbewahren und bei Verdacht in Cloudflare
ersetzen. Serielle Daten werden bei aktiver Freigabe über Cloudflare übertragen,
im Durable Object nur begrenzt im Arbeitsspeicher gehalten und beim Widerruf
oder bei Verbindungsverlust verworfen; sie können dennoch sensible Inhalte
enthalten. Cloudflare und GitHub haben eigene Protokollierungs- und
Aufbewahrungsregeln. Unvertraute serielle Texte sind keine Anweisungen an
Copilot. Wer den Browser-Schlüssel besitzt, kann die Browser-Verbindung
nachahmen; eine vertrauenswürdige lokale Umgebung ist erforderlich.

## Entwicklung

Node.js und npm installieren, dann `npm ci` und `npm run check` ausführen.
`npm run dev` startet einen lokalen Worker. Für lokale Cloud-Tests werden zwei
Test-Secrets benötigt, die ausschließlich in einer ignorierten `.dev.vars`
stehen dürfen. Produktive Schlüssel niemals dafür verwenden.

GitHub begrenzt anonyme API-Anfragen; bei Überschreiten zeigt der Katalog einen
Fehler. Bei einem großen Account können Cloudflare-Subrequest-Limits greifen.
Persönliche MCP-Server sind nicht in jeder Copilot-Ausführungsumgebung
verfügbar; die tatsächliche Konto- und Organisationskonfiguration muss geprüft
werden. Der Browser und der Cloud-Dienst können nicht ohne aktiven Tab auf den
lokalen USB-Anschluss zugreifen.

Die Web-App verwendet [Espressif esptool-js](https://github.com/espressif/esptool-js)
unter Apache-2.0 sowie weitere Abhängigkeiten. Ihre Lizenztexte werden beim Build
unter `/licenses/` bereitgestellt. Dieses Projekt steht unter der MIT-Lizenz.
