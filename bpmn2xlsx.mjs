// bpmn2xlsx.mjs — BPMN (Camunda-Export) -> Excel
// Aufruf: node bpmn2xlsx.mjs <eingabe.bpmn>
// Ausgabe: output_xlsx/<Basisname der Eingabe>.xlsx
import { readFile, access, mkdir } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { BpmnModdle } from 'bpmn-moddle';
import writeXlsxFile from 'write-excel-file/node';

const OUTPUT_DIR = 'output_xlsx';

// Spaltenbreiten (Excel-Zeichen­einheiten); Reihenfolge = Spaltenreihenfolge der Ausgabe.
const COLUMNS = [
  { width: 12 }, // Reihenfolge
  { width: 24 }, // ID
  { width: 36 }, // Name
  { width: 18 }, // Typ
  { width: 20 }, // Rolle
  { width: 40 }, // Dokumentation
  { width: 60 }, // Annotation
  { width: 60 }, // Weitere Annotationen
];

const HEADER = [
  'Reihenfolge', 'ID', 'Name', 'Typ', 'Rolle', 'Dokumentation', 'Annotation', 'Weitere Annotationen',
].map((value) => ({ value, fontWeight: 'bold' }));

// Textzelle; leere Werte werden zu null (leere Zelle). wrap = umbrechen + oben ausrichten.
function textCell(text, wrap = false) {
  if (!text) return null;
  return wrap
    ? { value: text, type: String, wrap: true, alignVertical: 'top' }
    : { value: text, type: String };
}

function usage() {
  console.error('Nutzung: node bpmn2xlsx.mjs <eingabe.bpmn> [--keep-numbering]');
  console.error('  --keep-numbering   führende Nummerierung im Namen beibehalten (Default: entfernen)');
}

// Führende Schrittnummerierung entfernen: "1. ", "18 ", "1.2) " ...
// Nur am Zeilenanfang mit nachfolgendem Whitespace, damit "3M" o. Ä. erhalten bleibt.
function stripLeadingNumber(name) {
  return name.replace(/^\d+(\.\d+)*[.)]?\s+/, '');
}

// 'bpmn:UserTask' -> 'User Task'
function readableType(type) {
  return String(type).replace(/^bpmn:/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
}

// BPMN-documentation eines Elements (mehrere Einträge mit \n verbunden)
function documentationOf(element) {
  return (element.documentation || [])
    .map((d) => d.text)
    .filter(Boolean)
    .join('\n');
}

// Knoten-ID -> Lane-Name, über alle (auch verschachtelten) LaneSets eines Prozesses
function rolesByNode(proc) {
  const map = new Map();
  const walk = (laneSets) => {
    for (const ls of laneSets || []) {
      for (const lane of ls.lanes || []) {
        for (const ref of lane.flowNodeRef || []) {
          if (ref?.id && lane.name) map.set(ref.id, lane.name);
        }
        if (lane.childLaneSet) walk([lane.childLaneSet]);
      }
    }
  };
  walk(proc.laneSets);
  return map;
}

// Excel-Blattname: max 31 Zeichen, verbotene Zeichen ersetzen, Kollisionen durchnummerieren
function sheetName(base, used) {
  let name = String(base || 'Prozess').replace(/[\[\]:*?/\\]/g, '_').trim().slice(0, 31);
  if (!name) name = 'Prozess';
  if (!used.has(name)) { used.add(name); return name; }
  for (let i = 2; ; i++) {
    const suffix = ` (${i})`;
    const candidate = name.slice(0, 31 - suffix.length) + suffix;
    if (!used.has(candidate)) { used.add(candidate); return candidate; }
  }
}

async function main() {
  const argv = process.argv.slice(2);
  const positionals = argv.filter((a) => !a.startsWith('-'));
  const flags = argv.filter((a) => a.startsWith('-'));
  const keepNumbering = flags.includes('--keep-numbering');
  const unknownFlags = flags.filter((f) => f !== '--keep-numbering');
  const inPath = positionals[0];
  if (!inPath || positionals.length > 1 || unknownFlags.length > 0) {
    usage();
    process.exit(2);
  }

  try {
    await access(inPath, constants.R_OK);
  } catch {
    throw new Error(`Eingabedatei nicht lesbar: ${inPath}`);
  }

  // Ausgabename = Eingabename mit Endung .xlsx, Ziel: output_xlsx/
  const baseName = path.basename(inPath, path.extname(inPath));
  const outPath = path.join(OUTPUT_DIR, `${baseName}.xlsx`);
  await mkdir(OUTPUT_DIR, { recursive: true });

  const xml = await readFile(inPath, 'utf8');
  const moddle = new BpmnModdle();
  const { rootElement: definitions } = await moddle.fromXML(xml);

  const roots = definitions.rootElements || [];
  const processes = roots.filter((el) => el.$type === 'bpmn:Process');
  const collaborations = roots.filter((el) => el.$type === 'bpmn:Collaboration');
  if (processes.length === 0) throw new Error('Kein bpmn:Process gefunden.');

  // Artefakte (TextAnnotation/Association) liegen i. d. R. am Collaboration,
  // bei reinen Prozess-Exporten am Process. Beide Quellen einsammeln.
  const annotationsById = new Map();
  const associations = [];
  const collectArtifacts = (artifacts) => {
    for (const a of artifacts || []) {
      if (a.$type === 'bpmn:TextAnnotation') annotationsById.set(a.id, a);
      else if (a.$type === 'bpmn:Association') associations.push(a);
    }
  };
  for (const c of collaborations) collectArtifacts(c.artifacts);
  for (const p of processes) collectArtifacts(p.artifacts);

  // Y-Position je Element aus dem Diagram Interchange (DI).
  // In BPMN-DI wächst y nach unten: größtes y = "unten".
  const yById = new Map();
  for (const diagram of definitions.diagrams || []) {
    for (const pe of diagram.plane?.planeElement || []) {
      if (pe.$type === 'bpmndi:BPMNShape' && pe.bpmnElement?.id && pe.bounds) {
        yById.set(pe.bpmnElement.id, pe.bounds.y);
      }
    }
  }

  // Participant-Name je Prozess (für Blattnamen)
  const participantNameByProcess = new Map();
  for (const c of collaborations) {
    for (const part of c.participants || []) {
      const ref = part.processRef?.id;
      if (ref) participantNameByProcess.set(ref, part.name || '');
    }
  }

  // Annotationen zu einem Knoten: über Associations, beide Enden prüfen.
  // Das Ende, das auf eine TextAnnotation zeigt, ist die Annotation; das andere der Schritt.
  // Liefert die unterste Annotation (größtes y) als primär, den Rest als "weitere"
  // (von oben nach unten sortiert).
  const annotationFor = (nodeId) => {
    const found = [];
    for (const assoc of associations) {
      const a = assoc.sourceRef?.id;
      const b = assoc.targetRef?.id;
      let annoId = null;
      if (a === nodeId && annotationsById.has(b)) annoId = b;
      else if (b === nodeId && annotationsById.has(a)) annoId = a;
      if (annoId) {
        const text = annotationsById.get(annoId).text;
        if (text) found.push({ text, y: yById.get(annoId) ?? -Infinity });
      }
    }
    if (found.length === 0) return { primary: '', others: '' };
    found.sort((x, y) => x.y - y.y); // aufsteigend: oben -> unten
    const bottom = found[found.length - 1];
    const rest = found.slice(0, -1);
    return {
      primary: bottom.text,
      others: rest.map((r) => r.text).join('\n\n'),
    };
  };

  if (processes.length > 1) {
    console.error(`Hinweis: ${processes.length} Prozesse gefunden, je Prozess ein Arbeitsblatt.`);
  }

  const sheets = [];
  const usedSheetNames = new Set();
  let totalSteps = 0;

  for (const proc of processes) {
    const nodesById = new Map();
    const flows = [];
    for (const el of proc.flowElements || []) {
      if (el.$type === 'bpmn:SequenceFlow') flows.push(el);
      else nodesById.set(el.id, el);
    }

    // Ausgehende Flows je Quelle
    const outBySource = new Map();
    for (const f of flows) {
      const src = f.sourceRef?.id;
      if (!src) continue;
      if (!outBySource.has(src)) outBySource.set(src, []);
      outBySource.get(src).push(f);
    }

    const label = participantNameByProcess.get(proc.id) || proc.name || proc.id;
    const roleByNode = rolesByNode(proc);

    // Verzweigung erkennen (v1: linearer Pfad)
    const hasGateway = [...nodesById.values()].some((n) => /Gateway/.test(n.$type));
    const hasBranch = [...outBySource.values()].some((arr) => arr.length > 1);
    if (hasGateway || hasBranch) {
      console.error(
        `Warnung: Prozess "${label}" enthält Gateways/Verzweigungen. v1 nimmt einen linearen Pfad an; die Reihenfolge ist dann nicht eindeutig.`,
      );
    }

    // Startknoten: StartEvent, sonst Knoten ohne eingehenden Flow
    let current =
      [...nodesById.values()].find((n) => n.$type === 'bpmn:StartEvent') ||
      [...nodesById.values()].find((n) => !flows.some((f) => f.targetRef?.id === n.id));

    const sheet = { sheet: sheetName(label, usedSheetNames), columns: COLUMNS, data: [HEADER] };
    sheets.push(sheet);

    if (!current) {
      console.error(`Warnung: Prozess "${label}" hat keinen Startknoten; Blatt bleibt leer.`);
      continue;
    }

    const visited = new Set();
    let order = 0; // Startereignis erhält die Nummer 0
    while (current && !visited.has(current.id)) {
      visited.add(current.id);
      const { primary, others } = annotationFor(current.id);
      const name = keepNumbering ? (current.name || '') : stripLeadingNumber(current.name || '');
      sheet.data.push([
        { value: order++, type: Number },
        textCell(current.id),
        textCell(name),
        textCell(readableType(current.$type)),
        textCell(roleByNode.get(current.id) || ''),
        textCell(documentationOf(current), true),
        textCell(primary, true),
        textCell(others, true),
      ]);
      totalSteps++;
      const out = outBySource.get(current.id) || [];
      current = out[0] ? nodesById.get(out[0].targetRef?.id) : null;
    }

    // Härtung: hat der lineare Pfad alle Knoten erreicht?
    if (visited.size < nodesById.size) {
      const missing = [...nodesById.values()]
        .filter((n) => !visited.has(n.id))
        .map((n) => n.name || n.id);
      console.error(
        `Warnung: Prozess "${label}" — nur ${visited.size} von ${nodesById.size} Knoten erreicht. ` +
          `Nicht im linearen Pfad: ${missing.join(', ')}.`,
      );
    }
  }

  await writeXlsxFile(sheets).toFile(outPath);
  console.log(`Fertig: ${processes.length} Prozess(e), ${totalSteps} Schritte -> ${outPath}`);
}

main().catch((err) => {
  console.error(`Fehler: ${err.message}`);
  process.exit(1);
});
