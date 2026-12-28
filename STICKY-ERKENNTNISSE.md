# Sticky-Erkenntnisse

## 2026-12-28 CrossPlay-Release-Images (crossplay-backgammon@16bff648c7f82b9a503715d80bc2392e01e3432b)

Das Release v0.1.0 unterscheidet ein vollständiges USB-Image von einer
Update-Datei für die Installation auf dem Gerät. Die Installationsanleitung
ordnet das vollständige Sticky-Image dem Flash-Offset `0x0` zu. Status: [Q].
Controller: unabhängig.
Quelle: [Release](https://github.com/Knipsknirps/crossplay-backgammon/releases/tag/v0.1.0),
[Installationsanleitung](https://github.com/Knipsknirps/crossplay-backgammon/blob/16bff648c7f82b9a503715d80bc2392e01e3432b/docs/install.md).

## 2026-12-28 Persönliche MCP-Server (github/docs@4810584fb4e8cbac9a162cda0bdcad0b35de0dea)

Persönliche MCP-Server können sitzungsübergreifend für Cloud-Sandboxes
konfiguriert werden; Organisationsfreigaben und die Art der Ausführungsumgebung
beeinflussen die Verfügbarkeit. Status: [Q]. Controller: unabhängig.
Quelle: [GitHub-Dokumentation](https://github.com/github/docs/blob/4810584fb4e8cbac9a162cda0bdcad0b35de0dea/content/copilot/concepts/customizations/mcp.md).

## 2026-12-28 Cloud-Brücke und Release-Anzeige (sticky-web-flasher@d7a6185161de9724a66335d4dff7eecc962ec06d)

Lokale Tests prüfen die explizite Freigabe serieller Daten, das Verfallen von
Flash-Anfragen bei Verbindungsverlust und das Ablehnen ungeprüfter Images.
Ein Browser-Test verwendete ein simuliertes serielles Gerät. Status: [SIM].
Controller: unabhängig.
Quelle: [Bridge-Tests](https://github.com/Knipsknirps/sticky-web-flasher/blob/d7a6185161de9724a66335d4dff7eecc962ec06d/test/bridge.test.js),
[Worker-Tests](https://github.com/Knipsknirps/sticky-web-flasher/blob/d7a6185161de9724a66335d4dff7eecc962ec06d/test/worker.test.js).

Ein lokaler MCP-Referenzclient (TypeScript-SDK 1.32.3) konnte sich mit dem Worker verbinden, die
Werkzeuge auflisten und `list_firmware` ausführen. Dies belegt noch nicht die
Verfügbarkeit in Copilot-Cloud-Sitzungen. Status: [SIM]. Controller: unabhängig.
Quelle: [Worker-Quellstand](https://github.com/Knipsknirps/sticky-web-flasher/blob/d7a6185161de9724a66335d4dff7eecc962ec06d/worker/index.js),
[MCP-TypeScript-SDK 1.32.3](https://www.npmjs.com/package/@modelcontextprotocol/sdk/v/1.32.3).

Die bereitgestellte Webseite zeigte laut Nutzer-Screenshot den Release-Katalog
mit einem freigegebenen Full-Image und gesperrten Update-/App-Images an.
Status: [Q]. Controller: unabhängig. Quelle: Nutzerrückmeldung im Chat,
[Quellstand](https://github.com/Knipsknirps/sticky-web-flasher/blob/d7a6185161de9724a66335d4dff7eecc962ec06d/worker/catalog.js).

## 2026-12-28 MCP-Verbindung zur Cloud (sticky-web-flasher@d7a6185161de9724a66335d4dff7eecc962ec06d)

Eine persönliche Copilot-Cloud-Sitzung erreichte den MCP-Endpunkt des Workers.
Der Worker antwortete laut Nutzerprotokoll mit HTTP 401; die Anmeldung ist damit
für diesen Aufruf fehlgeschlagen. Status: [Q]. Controller: unabhängig.
Quelle: Nutzerrückmeldung im Chat,
[Authentifizierungs-Quellstand](https://github.com/Knipsknirps/sticky-web-flasher/blob/d7a6185161de9724a66335d4dff7eecc962ec06d/worker/index.js).

Nach dem Einrichten der Produktions-Runtime-Secrets lieferte eine neue
Copilot-Cloud-Sitzung laut Nutzer die erwartete Antwort von `list_firmware`.
Serieller Zugriff und Flashen auf echter Hardware sind damit nicht belegt.
Status: [Q]. Controller: unabhängig. Quelle: Nutzerrückmeldung im Chat,
[MCP-Werkzeug](https://github.com/Knipsknirps/sticky-web-flasher/blob/d7a6185161de9724a66335d4dff7eecc962ec06d/worker/index.js).

## 2026-12-28 Serielle Cloud-Ausgabe (sticky-web-flasher@d7a6185161de9724a66335d4dff7eecc962ec06d)

Laut Nutzer zeigte der Browser serielle Ausgabe des angeschlossenen Sticky;
nach ausdrücklicher Freigabe meldete ein neuer Copilot-Cloud-Chat das Gerät
online und gab mit `read_serial` eine Zusammenfassung der Boot-Ausgabe aus.
Ein Flash-Vorgang wurde nicht durchgeführt. Status: [HW] (Nutzerbericht).
Controller: SSD1677. Quelle: Nutzerrückmeldung im Chat,
[Browser-Quellstand](https://github.com/Knipsknirps/sticky-web-flasher/blob/d7a6185161de9724a66335d4dff7eecc962ec06d/web/app.js),
[MCP-Werkzeuge](https://github.com/Knipsknirps/sticky-web-flasher/blob/d7a6185161de9724a66335d4dff7eecc962ec06d/worker/index.js).

## 2026-12-28 Persönlicher MCP-Zugang über Repository-Grenzen (sticky-web-flasher@d7a6185161de9724a66335d4dff7eecc962ec06d)

Der persönliche MCP-Server ist nicht an das Flasher-Repository gebunden;
seine Verfügbarkeit hängt von Cloud-Sitzung und Konto- bzw.
Organisationskonfiguration ab. Status: [Q]. Controller: unabhängig.
Quelle: [GitHub-Dokumentation](https://github.com/github/docs/blob/4810584fb4e8cbac9a162cda0bdcad0b35de0dea/content/copilot/concepts/customizations/mcp.md),
[Flasher-Anleitung](https://github.com/Knipsknirps/sticky-web-flasher/blob/d7a6185161de9724a66335d4dff7eecc962ec06d/README.md).
