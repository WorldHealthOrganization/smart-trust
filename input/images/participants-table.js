// Search and filters for the participants table that input/scripts/participant_engagement_figure.py
// writes into input/includes/participant_engagement_table.html. Without this script the whole table
// shows and the controls stay hidden. The messages are the page's own (translated) text.
for (const root of document.querySelectorAll("[data-participants-table]")) {
  const controls = root.querySelector(".pt-controls");
  const search = root.querySelector(".pt-search");
  const region = root.querySelector(".pt-region");
  const status = root.querySelector(".pt-status");
  const count = root.querySelector(".pt-count");
  const empty = root.querySelector(".pt-empty");
  const rows = [...root.querySelectorAll("tbody tr")];
  const template = count.textContent;
  const fold = (s) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
  const names = rows.map((tr) => fold(tr.cells[0].textContent));

  const apply = () => {
    const q = fold(search.value);
    let shown = 0;
    rows.forEach((tr, i) => {
      const match =
        (!q || names[i].includes(q)) &&
        (!region.value || tr.dataset.region === region.value) &&
        (!status.value || tr.dataset.status === status.value);
      tr.hidden = !match;
      if (match) shown++;
    });
    count.textContent = template.replace("{shown}", shown).replace("{total}", rows.length);
    empty.hidden = shown > 0;
  };

  for (const el of [search, region, status]) el.addEventListener("input", apply);
  controls.hidden = false;
  apply();
}
