# bpmn2XLSX

Liest eine aus Camunda exportierte **BPMN-Datei** und gibt die Prozessschritte als **Excel-Tabelle**
aus — mit Reihenfolge, Typ, Rolle aus der Lane, Dokumentation und den Textannotationen.

Gedacht für den Moment, in dem ein Prozessmodell die Modellierungswerkzeuge verlassen muss:
Abstimmung mit Fachbereichen, die kein BPMN lesen, Arbeitsanweisungen, Prüflisten, Migration in
ein anderes System. Das Diagramm bleibt die Quelle, die Tabelle ist das Arbeitsmittel.

## Voraussetzungen

Node.js ≥ 20.12. Zur Laufzeit ist kein Netzwerkzugriff nötig.

## Installation

```bash
git clone https://github.com/mensch-aufgabe-technik/bpmn2XLSX.git
cd bpmn2XLSX
npm install
```

## Ausprobieren

```bash
node bpmn2xlsx.mjs examples/beispiel-prozess.bpmn
# → output_xlsx/beispiel-prozess.xlsx
```

## Verwendung

```bash
node bpmn2xlsx.mjs <eingabe.bpmn> [--keep-numbering]
```

- `--keep-numbering` — führende Schrittnummerierung im Namen beibehalten. Ohne die Option werden
  `1. `, `18 `, `1.2) ` und Ähnliches am Zeilenanfang entfernt; `3M` bleibt erhalten.

Die Ausgabe landet in `output_xlsx/<Basisname>.xlsx`, **ein Arbeitsblatt je Prozess oder Pool**.

## Spalten

| Spalte | Herkunft |
|---|---|
| `Reihenfolge` | Startereignis = 0, dann entlang der Sequenzflüsse |
| `ID` | BPMN-Element-ID |
| `Name` | Elementname, ohne führende Nummerierung |
| `Typ` | lesbar aufbereitet, z. B. `User Task` |
| `Rolle` | Lane-Name aus dem `laneSet`, auch bei Verschachtelung |
| `Dokumentation` | `bpmn:documentation` des Schritts |
| `Annotation` | die grafisch **unterste** verknüpfte Textannotation |
| `Weitere Annotationen` | alle übrigen, von oben nach unten |

Die Zuordnung der Annotationen folgt der Bildgeometrie, nicht der XML-Reihenfolge: Was im
Diagramm unter einem Schritt steht, gilt als dessen Haupterläuterung.

## Grenzen der Version 1

Das Werkzeug nimmt einen **linearen Pfad** an. Es folgt vom Startereignis den Sequenzflüssen,
bis kein ausgehender Fluss mehr existiert.

- **Gateways und parallele Zweige** werden nicht verzweigt ausgegeben. Trifft der Lauf auf einen
  Knoten mit mehr als einem ausgehenden Fluss, erscheint eine Warnung auf stderr
- **Nicht erreichte Knoten** werden am Ende als Warnung mit ihren IDs aufgelistet — so fällt auf,
  wenn ein Teil des Modells durch die Linearisierung verloren geht
- **Subprozesse** werden nicht aufgelöst

Wer verzweigte Prozesse vollständig braucht, ist mit diesem Werkzeug nicht bedient. Für die
typische Arbeitsanweisung mit einem Hauptpfad reicht es.

Implementierungsdetails, Exit-Codes und die Eigenheiten des Camunda-8-Exports stehen in
[docs/TECHNIK.md](docs/TECHNIK.md).

## Passt dazu

Die Spalten der Ausgabe sind zugleich die Platzhalter, die
[xlsx2PPTX](https://github.com/mensch-aufgabe-technik/xlsx2PPTX) erwartet. Beide Werkzeuge
zusammen ergeben die Kette **BPMN → Excel → Foliensatz**: aus dem Prozessmodell wird eine
Arbeitsanweisung Schritt für Schritt, ohne dass jemand Inhalte abtippt.

xlsx2PPTX liefert genau den hier erzeugten Beispielprozess als fertiges Beispiel mit, samt
passendem Folien-Template:

```bash
node bpmn2xlsx.mjs examples/beispiel-prozess.bpmn
node ../xlsx2PPTX/xlsx2PPTX.js output_xlsx/beispiel-prozess.xlsx \
     ../xlsx2PPTX/examples/beispiel-prozess-template.pptx
```

## Abhängigkeiten

| Paket | Zweck | Lizenz |
|---|---|---|
| [bpmn-moddle](https://github.com/bpmn-io/bpmn-moddle) | BPMN-XML einlesen | MIT |
| [write-excel-file](https://gitlab.com/catamphetamine/write-excel-file) | Excel schreiben | MIT |

## Status und Support

Dieses Werkzeug ist intern bei der [Managentis GmbH](https://managentis.com) entstanden und wird
hier als Quellcode bereitgestellt, weil es anderen nützlich sein kann.

**Es gibt keinen Support, keine Roadmap und keine Gewährleistung.** Issues und Pull Requests
werden gelesen, aber es wird weder eine Reaktion noch eine Bearbeitung zugesagt. Wer das
Werkzeug produktiv einsetzen will, sollte damit rechnen, es selbst zu pflegen — dafür ist es
MIT-lizenziert.

Sicherheitsrelevante Funde bitte nicht als Issue, sondern wie in [SECURITY.md](SECURITY.md)
beschrieben melden.

## Lizenz

[MIT](LICENSE) · © 2026 Managentis GmbH

Entstanden im Bereich **Mensch Aufgabe Technik** der Managentis GmbH —
[managentis.com/menschaufgabetechnik](https://managentis.com/menschaufgabetechnik/)
