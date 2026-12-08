const thickness = document.getElementById('coupon-thickness');
const cutter = document.getElementById('coupon-cutter');
const download = document.getElementById('coupon-download');
const status = document.getElementById('coupon-status');
const result = document.getElementById('coupon-result');
const preview = document.getElementById('coupon-preview');
const widths = document.getElementById('coupon-widths');
const ns = 'http://www.w3.org/2000/svg';

const length = 50;
const left = 24;
const margin = 12;
const gap = 10;
const layoutWidth = left + length + margin;
let svg;

function shape(tag, attrs) {
  const item = document.createElementNS(ns, tag);
  for (const [key,value] of Object.entries(attrs)) item.setAttribute(key,value);
  return item;
}

function render() {
  const measured = thickness.valueAsNumber;
  const diameter = cutter.valueAsNumber;
  let message = '';
  if (thickness.validity.badInput || cutter.validity.badInput) {
    message = 'Enter numeric measurements in millimetres.';
  } else if (!thickness.value || !cutter.value) {
    message = 'Enter both measurements to generate the outlines.';
  } else if (!thickness.validity.valid || !cutter.validity.valid) {
    message = 'Enter a 6–25 mm panel edge and a 0.50–25 mm bit, to two decimal places.';
  } else if (diameter >= measured) {
    message = 'Use a bit smaller than the narrowest pocket so all five widths can be compared.';
  }
  svg = undefined;
  download.disabled = Boolean(message);
  result.hidden = Boolean(message);
  if (message) {
    status.textContent = message;
    return;
  }

  // Accumulate dimensions in hundredths of a millimetre.
  let y = margin * 100;
  const pockets = [0,10,20,30,40].map((extra,index) => {
    const width = Math.round(measured*100)+extra;
    const pocket = {id:index+1, y:y/100, width:width/100, extra:extra/100};
    y += width + gap*100;
    return pocket;
  });
  const height = (y-gap*100)/100+margin;
  const viewBox = `0 0 ${layoutWidth} ${height}`;
  svg = shape('svg',{width:`${layoutWidth}mm`,height:`${height}mm`,viewBox});
  const title = shape('title',{});
  title.textContent = 'Lunar Lander groove-fit trial, pocket boundaries in millimetres';
  svg.append(title);
  preview.setAttribute('viewBox',viewBox);
  preview.replaceChildren(shape('rect',{width:layoutWidth,height,fill:'#f0e4cc'}));
  widths.replaceChildren();
  for (const pocket of pockets) {
    const rect = {x:left,y:pocket.y,width:length,height:pocket.width};
    svg.append(shape('rect',{...rect,id:`pocket-${pocket.id}`,fill:'none',stroke:'#000','stroke-width':0.15}));
    preview.append(shape('rect',{...rect,fill:'#b0cdbf',stroke:'#28473a','stroke-width':0.35}));
    const label = shape('text',{x:margin,y:pocket.y+pocket.width/2,fill:'#24332d',
      'font-size':5,'dominant-baseline':'middle','text-anchor':'middle'});
    label.textContent = pocket.id;
    preview.append(label);
    const row = widths.insertRow();
    const number = document.createElement('th');
    number.scope = 'row';
    number.textContent = pocket.id;
    row.append(number);
    row.insertCell().textContent = pocket.width.toFixed(2);
    row.insertCell().textContent = pocket.extra.toFixed(2);
  }
  status.textContent = `Layout area ${layoutWidth} × ${height.toFixed(2)} mm. Allow additional scrap for hold-down.`;
}

for (const input of [thickness,cutter]) {
  input.disabled = false;
  input.addEventListener('input',render);
}
render();
download.addEventListener('click', () => {
  if (!svg) return;
  const xml = new XMLSerializer().serializeToString(svg);
  const url = URL.createObjectURL(new Blob([xml],{type:'image/svg+xml'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = `lander-groove-fit-${thickness.valueAsNumber.toFixed(2)}mm.svg`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
});
