'use strict';

const quote = document.getElementById('quote');
const rows = [...quote.querySelectorAll('tr[data-quantity]')];
const comparisons = [...quote.querySelectorAll('tr[data-quote-method]')];
const money = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'});

function updateQuote() {
  const totals = new Map();
  let extraSheet = null;

  for (const row of rows) {
    const price = row.querySelector('input');
    const output = row.querySelector('output');
    const scope = row.closest('[data-quote-scope]')?.dataset.quoteScope ?? 'common';
    if (!totals.has(scope)) totals.set(scope, {cost: 0, missing: 0, invalid: 0});
    const sum = totals.get(scope);

    if (!price.validity.valid) {
      sum.invalid++;
      output.value = 'Check price';
      continue;
    }
    if (price.value === '') {
      sum.missing++;
      output.value = 'Quote needed';
      continue;
    }

    const cents = Math.round(price.valueAsNumber * 100);
    const extended = Number(row.dataset.quantity) * cents;
    sum.cost += extended;
    output.value = money.format(extended / 100);
    if (price.id === 'heavy') extraSheet = cents;
  }

  const common = totals.get('common');
  for (const row of comparisons) {
    const method = totals.get(row.dataset.quoteMethod);
    writeTotals(row.id, {
      cost: common.cost + method.cost,
      missing: common.missing + method.missing,
      invalid: common.invalid + method.invalid,
    }, extraSheet);
  }
  if (!comparisons.length) writeTotals('', common, extraSheet);
}

function writeTotals(method, {cost, missing, invalid}, extraSheet) {
  const prefix = method ? `${method}-` : '';
  document.getElementById(`${prefix}recovery-total`).value = invalid ? 'Check prices' : money.format(cost / 100);
  document.getElementById(`${prefix}fallback-total`).value = invalid ? 'Check prices'
    : extraSheet === null ? 'Enter the ¾-inch sheet price' : money.format((cost + extraSheet) / 100);
  document.getElementById(`${prefix}missing-quotes`).textContent =
    `${missing} unpriced ${missing === 1 ? 'row' : 'rows'}${invalid ? ` · ${invalid} invalid` : ''}`;
}

quote.addEventListener('input', updateQuote);
quote.addEventListener('submit', event => event.preventDefault());
updateQuote();
