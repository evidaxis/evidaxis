"""The same named datasets and Vega-Lite templates as the Node build renderer."""
import argparse
from copy import deepcopy
from html import escape
import json
import math
from pathlib import Path
import re

import vl_convert

ROOT = Path(__file__).resolve().parent
WIDTHS = (358, 680)


def point_scale(values):
    values = [v for v in values if isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)]
    if not values:
        raise ValueError('Point scale needs numeric data')
    minimum, maximum = min(values), max(values)
    padding = (maximum - minimum) * .12 or abs(minimum) * .05 or 1
    low, high = minimum - padding, maximum + padding
    raw = (high - low) / 4
    power = 10 ** math.floor(math.log10(raw))
    step = next(n * power for n in (1, 2, 2.5, 5, 10) if n * power >= raw)
    start = math.floor(low / step)
    end = max(start + 4, math.ceil(high / step))
    ticks = [float(f'{(start + i) * step:.12g}') for i in range(end - start + 1)]
    return dict(domain=[ticks[0], ticks[-1]], ticks=ticks)


def prepare_spec(template, payload, width, config=None):
    if width not in WIDTHS:
        raise ValueError('Chart width must be 358 or 680')
    if not payload.get('title') or not payload.get('description'):
        raise ValueError('Chart title and description are required')
    spec = deepcopy(template)
    required = set()

    def visit(value):
        if isinstance(value, dict):
            if isinstance(value.get('data'), dict) and value['data'].get('name'):
                required.add(value['data']['name'])
            for child in value.values():
                visit(child)
        elif isinstance(value, list):
            for child in value:
                visit(child)

    visit(spec)
    for name in required:
        rows = payload.get('datasets', {}).get(name)
        if not isinstance(rows, list) or not rows:
            raise ValueError(f'Missing nonempty dataset: {name}')
    spec['datasets'] = deepcopy(payload['datasets'])
    # theme.json is the build snapshot made by theme.mjs for both stacks.
    spec['config'] = deepcopy(config) if config is not None else json.loads((ROOT / 'theme.json').read_text())
    def semantic_colours(value):
        if isinstance(value, dict):
            colour = value.get('encoding', {}).get('color')
            if isinstance(colour, dict) and colour.get('scale', {}).get('domain') == ['focus', 'peer']:
                colour['scale']['range'] = [spec['config']['mark']['color'], spec['config']['style']['peer']['fill']]
            for child in value.values():
                semantic_colours(child)
        elif isinstance(value, list):
            for child in value:
                semantic_colours(child)
    semantic_colours(spec)
    if spec.get('usermeta', {}).get('pointScale'):
        for channel in ('x', 'y'):
            encodings = []
            def axes(value, dataset=spec.get('data', {}).get('name')):
                if isinstance(value, dict):
                    dataset = value.get('data', {}).get('name', dataset)
                    for key in (channel, channel + '2'):
                        encoding = value.get('encoding', {}).get(key)
                        if isinstance(encoding, dict) and encoding.get('field') and (encoding.get('type') == 'quantitative' or key.endswith('2')):
                            encodings.append((encoding, dataset))
                    for key, child in value.items():
                        if key not in ('datasets', 'encoding'):
                            axes(child, dataset)
                elif isinstance(value, list):
                    for child in value:
                        axes(child, dataset)
            axes(spec)
            if not encodings:
                continue
            scale = point_scale([row.get(encoding['field']) for encoding, dataset in encodings for row in payload['datasets'][dataset]])
            for encoding, _dataset in encodings:
                if encoding.get('type') != 'quantitative':
                    continue
                encoding['scale'] = dict(encoding.get('scale', {}), zero=False, nice=False, domain=scale['domain'])
                if encoding.get('axis') is not None or 'axis' not in encoding:
                    encoding['axis'] = dict(encoding.get('axis', {}), values=scale['ticks'])
    spec['width'] = width
    spec['autosize'] = {'type': 'fit-x', 'contains': 'padding', 'resize': False}
    spec['padding'] = {'left': 8, 'right': 48, 'top': 26, 'bottom': 8}
    spec['description'] = payload['description']
    if spec.get('usermeta', {}).get('rowHeight'):
        count = len({row[spec['usermeta'].get('rowField', 'label')] for row in payload['datasets']['table']})
        spec['height'] = max(1, count) * spec['usermeta']['rowHeight']
    if spec.get('usermeta', {}).get('ranking'):
        small = width == 358
        spec['padding']['left'] = 8 if small else 170
        spec['padding']['right'] = 84
        if small:
            spec['height'] = len({row['label'] for row in payload['datasets']['table']}) * 54
        _band, _rule, median, point, values, names = spec['layer']
        median['mark']['color'] = spec['config']['rule']['color']
        if small:
            names['mark'].update(align='left', dy=-14)
            names['encoding']['x']['value'] = 0
            point['mark']['dy'] = 8
            values['mark']['dy'] = 8
    return spec


def accessible_svg(svg, payload):
    svg = re.sub(r'<(title|desc)\b[^>]*>[\s\S]*?</\1>', '', svg)
    metadata = (f'<title id="chart-title">{escape(payload["title"])}</title>'
                f'<desc id="chart-desc">{escape(payload["description"])}</desc>'
                '<style>text{font-variant-numeric:tabular-nums;font-feature-settings:"tnum" 1}</style>')
    return re.sub(r'<svg\b([^>]*)>', lambda m:
                  f'<svg{m[1]} role="img" aria-labelledby="chart-title chart-desc">{metadata}', svg, count=1)


def render_svg(template, payload, width, config=None):
    spec = prepare_spec(template, payload, width, config)
    # 1.9 bundles 6.4; use that explicitly rather than its default Vega-Lite 5.
    svg = vl_convert.vegalite_to_svg(spec, vl_version='6.4', show_warnings=True,
                                    allowed_base_urls=[])
    svg = accessible_svg(svg, payload)
    if len(svg.encode('utf-8')) > 30_000:
        raise ValueError('SVG exceeds 30 KB; reduce the chart or use the HTML table')
    return svg


def render_pair(template, payload, prefix, config=None):
    prefix = Path(prefix)
    prefix.parent.mkdir(parents=True, exist_ok=True)
    paths = []
    for width in WIDTHS:
        path = Path(f'{prefix}-{width}.svg')
        path.write_text(render_svg(template, payload, width, config), encoding='utf-8')
        paths.append(path)
    return paths


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('spec', type=Path)
    parser.add_argument('data', type=Path)
    parser.add_argument('output_prefix', type=Path)
    parser.add_argument('--theme', type=Path, help='Build theme snapshot, e.g. stand/.build/civic-uk/theme.json')
    args = parser.parse_args()
    render_pair(json.loads(args.spec.read_text()), json.loads(args.data.read_text()), args.output_prefix,
                json.loads(args.theme.read_text()) if args.theme else None)
