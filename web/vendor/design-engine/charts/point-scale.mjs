// One padded numeric domain for dots, intervals and their reference marks.
export function pointScale(values) {
  values = values.filter(value => typeof value === 'number' && Number.isFinite(value));
  if (!values.length) throw new Error('Point scale needs numeric data');
  const minimum = Math.min(...values), maximum = Math.max(...values);
  const padding = (maximum - minimum) * .12 || Math.abs(minimum) * .05 || 1;
  const low = minimum - padding, high = maximum + padding;
  const raw = (high - low) / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].find(n => n * power >= raw) * power;
  const start = Math.floor(low / step), end = Math.max(start + 4, Math.ceil(high / step));
  const ticks = Array.from({ length: end - start + 1 }, (_, i) => Number(((start + i) * step).toPrecision(12)));
  return { domain: [ticks[0], ticks.at(-1)], ticks };
}
