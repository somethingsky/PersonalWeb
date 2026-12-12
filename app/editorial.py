"""Normalize editorial labels outside Markdown fences and bound one-minute briefs."""

import re

SECTIONS = (
    '核心功能', '适用人群', '快速开始', '实际应用', '优势与局限', '相关项目',
    '关键事实', '背景', '影响与局限', '值得关注的三件事', '模型与产品',
    '开源动态', '趋势观察', '一句话总结',
)
ALIASES = {
    '主要功能': '核心功能', '重要功能': '核心功能', '应用场景': '实际应用',
    '适用对象': '适用人群', '优缺点': '优势与局限', '优势和局限': '优势与局限',
    '影响和局限': '影响与局限', '事件背景': '背景', '背景信息': '背景',
    '三件值得关注的事': '值得关注的三件事', '三件要闻': '值得关注的三件事',
    '模型和产品': '模型与产品', '行业趋势': '趋势观察', '一句话': '一句话总结',
}
LABELS = re.compile(r'^(标题|分类|领域|摘要|选读|一句话理解|一句话推荐|推荐理由)\s*[:：]\s*(.+)')
WRAPPERS = '#* \t【】「」[]：:'
PREFIX = re.compile(r'^(?:(?:栏目|栏目名称)\s*[:：].*|AI\s*资讯|GitHub\s*AI\s*项目|项目解读|新闻解读|每日简报|每[周月]回顾)(?:\s|$)',re.I)
NUMBER = re.compile(r'^(?:第?[一二三四五六七八九十\d]+[、.．)）]|[（(][一二三四五六七八九十\d]+[）)])\s*')


def section_name(text):
    clean = NUMBER.sub('', text.strip(WRAPPERS)).strip(WRAPPERS)
    return ALIASES.get(clean, clean)


def parse(text):
    """Models vary between bold labels, colon headings and bracketed titles."""
    raw = text.strip()
    wrapped = re.fullmatch(r'```(?:markdown|md)\s*\n(.*)\n```', raw, re.S | re.I)
    rows = (wrapped[1] if wrapped else raw).splitlines()
    body, labels = [], {}
    fenced = None
    for idx, line in enumerate(rows):
        stripped = line.strip()
        if stripped.startswith(('```', '~~~')):
            token = stripped[:3]
            if fenced is None or fenced == token:
                fenced = None if fenced else token
        if fenced or stripped.startswith(('```','~~~')):
            body.append(line)
            continue
        if not body:
            inner = stripped.strip(WRAPPERS)
            if not inner or stripped in ('---','***') or PREFIX.match(inner):
                continue
            match = LABELS.fullmatch(inner)
            if match:
                key = '分类' if match[1] == '领域' else match[1]
                if key not in ('标题','分类','摘要','选读'):
                    key = '摘要'
                labels[key] = match[2].strip('* ').strip()
                continue
            # A heading followed immediately by a metadata block is the title.
            if not labels and len(inner) < 120 and idx + 1 < len(rows) and re.match(
                    r'^(分类|领域|摘要)\s*[:：]', rows[idx+1].strip(WRAPPERS)):
                labels['标题'] = inner
                continue
        name = section_name(stripped)
        if name in SECTIONS or (name in ('影响', '局限') and '## 关键事实' in body):
            if body and body[-1]:
                body.append('')
            body.extend(['## ' + name, ''])
        else:
            body.append(line)
    content = re.sub(r'\n{3,}', '\n\n', '\n'.join(body)).strip()
    return labels, content or labels.get('摘要') or raw


def short_text(text, limit):
    """Prefer a full sentence or a clause over a chopped-off word."""
    text = re.sub(r'\[([^]]+)]\([^)]+\)', r'\1', text)
    text = re.sub(r'^#{1,6}\s+|\*{1,3}|`|__([^_]+)__', r'\1', text).strip(' \n-•')
    text = ' '.join(text.split())
    if len(text) <= limit:
        return text
    prefix = text[:limit-1]
    for boundary in ['。！？', '，；']:
        cut = max(prefix.rfind(c) for c in boundary)
        if cut >= limit * .47:
            return prefix[:cut+1] if boundary.startswith('。') else prefix[:cut] + '…'
    return prefix.rstrip('，、： ') + '…'


def format_brief(body):
    """Normalize the lead list and remove repeated titles above the five sections."""
    start = re.search(r'^## 值得关注的三件事\s*$', body, flags=re.M)
    if not start:
        return body
    text = body[start.start():]
    head, _, rest = text.partition('\n')
    leads, sep, sections = rest.partition('\n## ')
    rows = [line.strip() for line in leads.splitlines() if line.strip()]
    if len(rows) == 3:
        leads = '\n'.join('- ' + NUMBER.sub('', line).lstrip('•- ').removeprefix('* ') for line in rows)
    return head + '\n\n' + leads.strip() + ('\n\n## ' + sections if sep else '')


def compact_brief(body):
    """Keep three leads and one useful line per remaining section on overflow."""
    if len(body) <= 500:
        return body
    pieces = re.split(r'^##\s+(.+?)\s*$', body, flags=re.M)
    if len(pieces) == 1:
        return short_text(body, 495)
    groups = {}
    for heading, text in zip(pieces[1::2], pieces[2::2]):
        name = section_name(heading)
        if name not in SECTIONS[-5:]:
            continue
        rows = [NUMBER.sub('', line.strip()).strip('- •') for line in text.splitlines() if line.strip()]
        if rows:
            groups[name] = rows[:3] if name == SECTIONS[-5] else rows[:1]
    if not groups:
        return short_text(body, 495)

    def render():
        blocks = []
        for name in SECTIONS[-5:]:
            if groups.get(name):
                entries = [('- ' if name == SECTIONS[-5] else '') + row for row in groups[name]]
                blocks.append('## ' + name + '\n\n' + '\n'.join(entries))
        return '\n\n'.join(blocks)

    # Subtract complete sentences, never take a fixed number of characters
    # from a statistic, proper noun, comparison or quote.
    for name, rows in groups.items():
        groups[name] = [short_text(row, len(row)+1) for row in rows]
    result = render()
    if len(result) <= 500:
        return result
    for boundary in [r'(?<=[。！？])', r'(?=[；，])']:
        rows = sorted(((len(row), name, i) for name in groups
                       for i, row in enumerate(groups[name])), reverse=True)
        for size, name, index in rows:
            row = groups[name][index]
            cuts = [m.start() for m in re.finditer(boundary, row) if 18 <= m.start() < size-1]
            if not cuts:
                continue
            target = size - (len(result)-500)
            cut = max((n for n in cuts if n <= target), default=cuts[0])
            groups[name][index] = row[:cut].rstrip() + ('。' if row[cut] in '；，' else '')
            result = render()
            if len(result) <= 500:
                return result
    for name in ('一句话总结','趋势观察','模型与产品','开源动态'):
        groups.pop(name, None)
        result = render()
        if len(result) <= 500 and result:
            return result
    return short_text(result or body, 495)


def headline(text):
    """Only remove whole trailing topics when the supplied headline is too long."""
    text = text.strip(' *。')
    if len(text) <= 38:
        return text
    cuts = [m.start() for m in re.finditer(r'[，、；]', text[:39]) if m.start() >= 8]
    return text[:cuts[-1]] if cuts else ''


def _lead(item, repo=False):
    """Use one complete sentence from a single source, or its Chinese title."""
    title = item.get('display_title','')
    options = [item.get('teaser',''), item.get('analysis',''), title]
    for option in options:
        if not option or option.startswith('#'):
            continue
        sentence = re.split(r'(?<=[。！？])|\n', option, maxsplit=1)[0]
        sentence = short_text(sentence, len(sentence)+1)
        if sentence.endswith(('…','...')) or not re.search('[一-鿿]', sentence):
            continue
        if 15 <= len(sentence) <= 70:
            break
    else:
        sentence = title if re.search('[一-鿿]', title) and len(title) <= 70 else ''
    if not sentence:
        return ''
    if sentence[-1] not in '。！？':
        sentence += '。'
    source = item['title'] if repo else item.get('description','')
    if source and not sentence.casefold().startswith(source.casefold()):
        return source + ' · ' + sentence
    return sentence


def curate(body, picks, pool, repos, title):
    """Pin each lead to the same item as the reading link, then add other topics."""
    leads = [_lead(item) for item in picks]
    if len(leads) != 3 or not all(leads):
        return compact_brief(body)
    chunks = re.split(r'^##\s+(.+?)\s*$', body, flags=re.M)
    notes = {section_name(name): row.strip() for name,row in zip(chunks[1::2],chunks[2::2])}
    used = {item['url'] for item in picks}

    def additional(pattern):
        for item in pool:
            labels = ' '.join(item.get(k,'') for k in ('topic','display_title','title'))
            if item['url'] not in used and re.search(pattern, labels, re.I):
                sentence = _lead(item)
                if sentence:
                    used.add(item['url'])
                    return sentence
        return ''

    models = additional(r'模型|产品|助手|语音|model|assistant')
    project = next((line for item in repos[:3] if (line := _lead(item, True))), '')
    project = project or additional(r'开源|开放数据|open.source')
    blocks = ['## 值得关注的三件事\n\n'+'\n'.join('- '+lead for lead in leads)]
    for name, override in [('模型与产品',models), ('开源动态',project), ('趋势观察',''), ('一句话总结','')]:
        text = override or notes.get(name, '')
        if not text and name == '一句话总结' and title:
            text = title + '。'
        if text:
            blocks.append('## ' + name + '\n\n' + text)
    return compact_brief('\n\n'.join(blocks))
