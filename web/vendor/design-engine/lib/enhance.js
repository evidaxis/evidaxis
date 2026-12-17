// Progressive enhancement: all rows, links and disclosure content are in HTML.
const tocWidth = matchMedia('(min-width: 768px)');
const updateToc = () => { for (const toc of document.querySelectorAll('details.toc')) toc.open = tocWidth.matches; };
updateToc();
tocWidth.addEventListener('change', updateToc);
const catalogWidth = matchMedia('(min-width: 1024px)');
const updateCatalogHelp = () => { for (const details of document.querySelectorAll('details.catalog-questions')) details.open = catalogWidth.matches; };
updateCatalogHelp();
catalogWidth.addEventListener('change', updateCatalogHelp);
for (const control of document.querySelectorAll('[data-enhance-only]')) control.hidden = false;
for (const input of document.querySelectorAll('[data-table-search]')) {
  const block = input.closest('.table-preview');
  input.addEventListener('input', () => {
    const query = input.value.trim().toLocaleLowerCase();
    let count = 0;
    for (const row of block.querySelectorAll('tbody tr')) {
      const matches = row.textContent.toLocaleLowerCase().includes(query);
      row.hidden = !matches && row.dataset.focus !== 'true';
      if (matches) count++;
    }
    if (query) for (const details of block.querySelectorAll('details')) details.open = true;
    block.querySelector('.search-status').textContent = count ? `Rows found: ${count}` : 'No matches. Clear the search.';
  });
}
for (const block of document.querySelectorAll('.b-list_filters')) {
  const scope = block.closest('.engine-page') ?? block.parentElement;
  const selects = [...block.querySelectorAll('[data-list-filter]')];
  for (const select of selects) select.addEventListener('change', () => {
    const cards = [...scope.querySelectorAll('.b-list_item')];
    let count = 0;
    for (const card of cards) {
      card.hidden = selects.some(control => control.value && card.getAttribute(`data-${control.name}`) !== control.value);
      if (!card.hidden) count++;
    }
    if (selects.some(control => control.value)) for (const details of scope.querySelectorAll('#companies details, .b-items details')) details.open = true;
    block.querySelector('.filter-status').textContent = count ? `Companies found: ${count}` : 'No matches. Clear the office area filter.';
  });
}
// MOJ sortable-table behaviour with native table semantics and no JS dependency.
for (const table of document.querySelectorAll('.govuk-table')) {
  const headers = [...table.querySelectorAll('thead th')];
  const body = table.querySelector('tbody');
  if (!body || body.rows.length < 2) continue;
  const preview = table.closest('.table-preview');
  const bodies = preview ? [...preview.querySelectorAll('tbody')] : [body];
  const groupHeaders = preview ? [...preview.querySelectorAll('thead th')] : headers;
  headers.forEach((header, index) => {
    const label = header.textContent;
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = label;
    header.textContent = ''; header.append(button); header.setAttribute('aria-sort', 'none');
    button.addEventListener('click', () => {
      const direction = header.getAttribute('aria-sort') === 'ascending' ? -1 : 1;
      const lengths = bodies.map(body => body.rows.length);
      const rows = bodies.flatMap(body => [...body.rows]);
      rows.sort((a, b) => {
        if (a.dataset.focus === 'true' || b.dataset.focus === 'true') return a.dataset.focus === b.dataset.focus ? 0 : a.dataset.focus === 'true' ? -1 : 1;
        const x = a.cells[index], y = b.cells[index];
        const result = x.dataset.sortValue != null && y.dataset.sortValue != null ? parseFloat(x.dataset.sortValue) - parseFloat(y.dataset.sortValue) : x.textContent.localeCompare(y.textContent, document.documentElement.lang);
        return direction * result;
      });
      let offset = 0;
      bodies.forEach((target, i) => {
        for (const row of rows.slice(offset, offset + lengths[i])) target.append(row);
        offset += lengths[i];
      });
      groupHeaders.forEach((h, i) => h.setAttribute('aria-sort', i % headers.length === index ? direction === 1 ? 'ascending' : 'descending' : 'none'));
    });
  });
}
