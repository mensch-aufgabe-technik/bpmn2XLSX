# Sicherheit

## Schwachstellen melden

Sicherheitsrelevante Funde bitte **nicht** als öffentliches Issue anlegen, sondern über
[managentis.com/kontakt](https://managentis.com/kontakt/) melden. Eine Rückmeldung erfolgt,
sobald es der Projektbetrieb zulässt — eine feste Reaktionszeit wird nicht zugesagt.

## Unterstützte Versionen

Gepflegt wird ausschließlich der aktuelle Stand des `main`-Branch. Für ältere Stände gibt es
keine Rückportierungen.

## Bekannte Rahmenbedingungen

- Das Werkzeug verarbeitet lokale Dateien und stellt zur Laufzeit **keine Netzwerkverbindungen** her.
- BPMN-Dateien sind XML. Geparst wird mit `bpmn-moddle`; externe Entities werden nicht aufgelöst.
  Dennoch gilt: BPMN-Dateien aus unbekannter Quelle nicht ungeprüft verarbeiten.
- **Prozessmodelle sind oft vertraulich.** Wer dieses Werkzeug einsetzt, sollte darauf achten,
  weder Eingabedateien noch erzeugte Excel-Dateien versehentlich in ein Repository zu committen.
  Die mitgelieferte `.gitignore` schließt `input_bpmn/` und `output_xlsx/` deshalb aus.
