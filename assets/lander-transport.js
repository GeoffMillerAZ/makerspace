const width = document.getElementById('carry-width');
const height = document.getElementById('carry-height');
const summary = document.getElementById('carry-summary');
const rows = [...document.querySelectorAll('[data-envelope]')];

function update() {
  const w = width.valueAsNumber;
  const h = height.valueAsNumber;
  if (!width.validity.valid || !height.validity.valid || !Number.isFinite(w+h)) {
    summary.textContent = 'Enter both positive measurements to compare the envelopes.';
    for (const row of rows) row.querySelector('.carry-result').textContent = 'Enter an opening size';
    return;
  }
  let count = 0;
  for (const row of rows) {
    const d = row.dataset.envelope.split(',').map(Number);
    const options = [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]
      .filter(([a,b]) => d[a]<=w && d[b]<=h)
      .sort((a,b) => Math.min(w-d[b[0]],h-d[b[1]]) - Math.min(w-d[a[0]],h-d[a[1]]) || d[a[2]]-d[b[2]]);
    const result = row.querySelector('.carry-result');
    if (!options.length) {
      result.textContent = 'No right-angle orientation fits';
      continue;
    }
    const [x,y,z] = options[0];
    const slack = Math.min(w-d[x],h-d[y]);
    result.textContent = `${d[x]} × ${d[y]} mm face · ${d[z]} mm carry depth · ${slack} mm least spare space`;
    count++;
  }
  summary.textContent = `${count} of ${rows.length} model envelopes fit this straight opening in a right-angle orientation. Turns and handling remain unchecked.`;
}
width.addEventListener('input',update);
height.addEventListener('input',update);
update();
