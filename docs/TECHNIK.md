# Technische Details

Ergänzung zur [README](../README.md) für alle, die den Code lesen oder ändern wollen. Aufruf,
Optionen und Spaltenbedeutung stehen dort und werden hier nicht wiederholt.

Maßgeblich ist `bpmn2xlsx.mjs`.

## Verhalten im Detail

- **Ein Arbeitsblatt je Prozess oder Pool.** Blattname = Participant-Name, auf 31 Zeichen gekürzt
  (Excel-Grenze). Die Zeichen `[]:*?/\` werden zu `_`, Namenskollisionen durchnummeriert.
- **Reihenfolge** entsteht linear: Start ist das `bpmn:StartEvent`, ersatzweise ein Knoten ohne
  eingehenden Fluss. Von dort wird `sequenceFlow` gefolgt, bis kein ausgehender Fluss mehr
  existiert. Eine Besuchsmenge verhindert Endlosschleifen bei zyklischen Modellen.
- **Name** wird von führender Schrittnummerierung befreit: `1. `, `18 `, `1.2) ` und Ähnliches am
  Zeilenanfang mit folgendem Whitespace. `3M` und vergleichbare Fälle bleiben erhalten, weil
  kein Whitespace folgt. Mit `--keep-numbering` unterbleibt das Kürzen.
- **Rolle** kommt aus dem `laneSet`, auch bei verschachtelten Lanes. Ohne Lanes bleibt die
  Spalte leer.
- **Dokumentation** aus `bpmn:documentation`; mehrere Einträge werden mit `\n` verbunden.
- **Annotationen** je Schritt aus den `association`-Verknüpfungen, wobei beide Enden geprüft
  werden. Die grafisch **unterste** Annotation (größtes y im BPMN-DI) landet in `Annotation`,
  alle übrigen von oben nach unten in `Weitere Annotationen`.
- **Verzweigung:** Ein Gateway oder ein Knoten mit mehr als einem ausgehenden Fluss erzeugt eine
  Warnung auf stderr; ausgegeben wird trotzdem ein linearer Pfad.
- **Erreichbarkeit:** Erreicht der lineare Pfad nicht alle Knoten, folgt am Ende eine Warnung mit
  den fehlenden IDs. Das fängt Verzweigungen und abgehängte Knoten sichtbar ab.
- **Exit-Codes:** fehlende oder unlesbare Eingabe → Meldung und Exit 1. Falsche Anzahl Argumente
  → Verwendungshilfe und Exit 2. Hinweise und Warnungen gehen auf stderr, nicht auf stdout.

## Eigenheiten des Camunda-8-Cloud-Exports

Diese vier Punkte kosten beim Nachbauen am meisten Zeit:

- Import als `import { BpmnModdle } from 'bpmn-moddle'` — v10 hat keinen Default-Export mehr.
- TextAnnotations und Associations hängen am `bpmn:Collaboration`, nicht am Process. Fallback im
  Code ist `process.artifacts`.
- `sourceRef` und `targetRef` sind bereits aufgelöste Objekte, die ID steht in `.id`. Die
  Richtung einer Association variiert, deshalb werden beide Enden geprüft.
- Y-Positionen stehen in `definitions.diagrams[].plane.planeElement` als `bpmndi:BPMNShape`. In
  BPMN-DI wächst y nach unten — das größte y ist also die unterste Form.

## Nicht abgedeckt

Gateways mit verzweigter Ausgabe und Subprozesse. Siehe [Grenzen der Version 1](../README.md#grenzen-der-version-1)
in der README.
