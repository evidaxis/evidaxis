export function independence(brand) {
  return brand.independence ?? (brand.department ? `Independent site. Not affiliated with ${brand.department} or GOV.UK.` : '');
}
export function shortIndependence(brand) {
  return brand.department ? `Not affiliated with ${brand.department} or GOV.UK.` : independence(brand);
}
export function pageBrand(page, brand) {
  const source = page.blocks.answer_hero.provenance;
  const href = page.blocks.primary_action?.href ?? source.url;
  const department = source.department ?? (/courts\.ca\.gov/.test(href) ? 'Judicial Council of California' : /courts\.alaska\.gov/.test(href) ? 'Alaska Court System' : /^DVSA\b/.test(source.source) ? 'DVSA' : source.source);
  return { ...brand, ...page.brand, department: page.brand?.department ?? department };
}
