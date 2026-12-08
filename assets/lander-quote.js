'use strict';

const quote = document.getElementById('quote');
const rows = [...quote.querySelectorAll('tr[data-quantity]')];
const money = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'});

function updateQuote() {
  let total = 0;
  let extraSheet = null;
  let missing = 0;
  let invalid = 0;

  for (const row of rows) {
    const price = row.querySelector('input');
    const output = row.querySelector('output');

    if (!price.validity.valid) {
      invalid++;
      output.value = 'Check price';
      continue;
    }
    if (price.value === '') {
      missing++;
      output.value = 'Quote needed';
      continue;
    }

    const cents = Math.round(price.valueAsNumber * 100);
    const extended = Number(row.dataset.quantity) * cents;
    total += extended;
    output.value = money.format(extended / 100);
    if (price.id === 'heavy') extraSheet = cents;
  }

  document.getElementById('recovery-total').value = invalid ? 'Check prices' : money.format(total / 100);
  document.getElementById('fallback-total').value = invalid ? 'Check prices'
    : extraSheet === null ? 'Enter the ¾-inch sheet price' : money.format((total + extraSheet) / 100);
  document.getElementById('missing-quotes').textContent =
    `${missing} unpriced ${missing === 1 ? 'row' : 'rows'}${invalid ? ` · ${invalid} invalid` : ''}`;
}

quote.addEventListener('input', updateQuote);
quote.addEventListener('submit', event => event.preventDefault());
updateQuote();
