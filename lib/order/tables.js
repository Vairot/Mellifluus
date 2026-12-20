// Plätze im Café. Jeder Tisch bekommt einen eigenen QR-Aufsteller mit dieser Bezeichnung
// (qr.html druckt sie), damit das Personal weiß, wohin es die Bestellung bringt.
// Anzahl und Namen an das Café anpassen, z. B. auch 'Fenster', 'Terrasse 1'.
export const TABLES = Array.from({length: 12}, (_, i) => String(i + 1));

export const isTable = (t) => TABLES.includes(String(t));
