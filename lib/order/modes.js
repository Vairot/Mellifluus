// Service-Varianten für die Demo (zum Besprechen mit dem Küchenchef). In der Demo umschaltbar
// auf qr.html; die Wahl gilt für alle Seiten im selben Browser. Später bleibt nur eine Variante.
//
//   tisch   A  Fester QR-Aufsteller je Tisch, Personal bringt an den Tisch.        (Standard)
//   nummer  B  Ein QR-Code für alle, persönliche Nummer, Gast holt an der Theke ab.
//   beides  C  Ein QR-Code für alle, Gast wählt seinen Tisch, bekommt eine Nummer,
//              Personal bringt an den Tisch.
export const MODES = {
  tisch: {
    letter: 'A',
    title: 'Fester Tisch-QR-Code',
    short: 'Jeder Tisch hat einen eigenen QR-Aufsteller mit Nummer. Das Personal bringt alles an den Tisch.',
    needsTable: true,
    tableFromQr: true,
    serve: true,
  },
  nummer: {
    letter: 'B',
    title: 'Nur persönliche Nummer',
    short: 'Ein QR-Code für alle Tische. Der Gast bekommt eine Nummer und holt an der Theke ab, sobald sein Handy „Bitte abholen“ zeigt.',
    needsTable: false,
    tableFromQr: false,
    serve: false,
  },
  beides: {
    letter: 'C',
    title: 'Nummer und Tisch',
    short: 'Ein QR-Code für alle Tische. Der Gast tippt seine Tischnummer ein, bekommt eine persönliche Nummer, das Personal bringt an den Tisch.',
    needsTable: true,
    tableFromQr: false,
    serve: true,
  },
};

export const DEFAULT_MODE = 'tisch';
export const modeOf = (id) => MODES[id] || MODES[DEFAULT_MODE];
