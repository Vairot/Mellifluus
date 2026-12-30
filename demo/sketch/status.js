// Opening status in Berlin time. Sketch only: the full build takes hours and holidays from business.ts.
(() => {
  const week = { 0: ["9:00", "19:00"], 1: ["9:00", "18:00"], 3: ["9:00", "18:00"], 4: ["9:00", "18:00"], 5: ["9:00", "19:00"], 6: ["9:00", "19:00"] };
  const holidays = ["2027-01-01","2027-03-26","2027-03-29","2027-05-01","2027-05-06","2027-05-17","2027-05-27","2027-10-03","2027-11-01","2027-12-25","2027-12-26"];
  const names = ["Sonntag","Montag","Dienstag","Mittwoch","Donnerstag","Freitag","Samstag"];
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Berlin" }));
  const of = (d) => {
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
    return holidays.includes(key) ? ["9:00", "16:00"] : week[d.getDay()];
  };
  const min = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  const m = now.getHours() * 60 + now.getMinutes(), today = of(now);
  let open = false, long, short;
  if (today && m >= min(today[0]) && m < min(today[1])) { open = true; long = `Jetzt geöffnet bis ${today[1]}`; short = `Offen bis ${today[1]}`; }
  else if (today && m < min(today[0])) { long = `Heute ab ${today[0]} geöffnet`; short = `Ab ${today[0]}`; }
  else {
    for (let i = 1; i < 8; i++) {
      const d = new Date(now); d.setDate(d.getDate() + i); const h = of(d);
      if (h) { const day = i === 1 ? "morgen" : names[d.getDay()]; long = `${today ? "Geschlossen" : "Ruhetag"}, ${day} ab ${h[0]}`; short = `${day[0].toUpperCase()+day.slice(1)} ab ${h[0]}`; break; }
    }
  }
  for (const el of document.querySelectorAll("[data-status]")) { el.textContent = el.dataset.status === "short" ? short : long; el.toggleAttribute("data-open", open); }
  for (const li of document.querySelectorAll(`[data-day="${now.getDay()}"]`)) li.setAttribute("aria-current", "date");
})();
