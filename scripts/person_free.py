"""Person-free handle matching for the Hugging Face publication mirror.

Same rules as web/src/lib/personFree.mjs: a GitHub login counts when it appears
as a path or slug prefix (``handle/``), as an ``@mention``, or as a standalone
word when it is distinctive (4+ characters and not only digits). Short or
all-digit handles count only in an explicit GitHub context (``github.com/`` or
``repos/``).
"""
from __future__ import annotations

import json
import hashlib
import math
import secrets
from functools import lru_cache
import re
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit

SLUG = re.compile(r"(?<![a-z0-9_.-])([a-z0-9][a-z0-9-]{0,38})(?=/)")
MENTION = re.compile(r"(?<![a-z0-9_.-])@([a-z0-9][a-z0-9-]{0,38})(?![a-z0-9-])")
WORD = re.compile(r"(?<![a-z0-9-])[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?![a-z0-9-])")
DEPENDENCY_WORD = re.compile(r"[a-z0-9]+(?:-+[a-z0-9]+)*")
GITHUB_CONTEXT = re.compile(r"(?:github\.com/|repos/)$")
# Explicit GitHub contexts count ANY handle, whatever its length (review 2026-10-04):
# a profile URL without a trailing slash, a Pages host, a raw-content path.
GH_PROFILE = re.compile(r"github\.com/([a-z0-9][a-z0-9-]{0,38})(?![a-z0-9-])")
GH_PAGES = re.compile(r"(?<![a-z0-9-])([a-z0-9][a-z0-9-]{0,38})\.github\.io(?![a-z0-9-])")
GH_RAW = re.compile(r"githubusercontent\.com/([a-z0-9][a-z0-9-]{0,38})/")
_FULL_NAME = re.compile(r"^[^/]+/[^/]+$")
_BAD_PERCENT = re.compile(r"%(?![0-9A-Fa-f]{2})")
_SCHEME = re.compile(r"^[a-zA-Z][a-zA-Z+\-.]*:")

# Free-text fields the site does not publish once they reveal a handle.
# `note` is omitted from the public entity JSON; a revealing value is dropped.
FREE_TEXT_KEYS = frozenset({"note", "proxy", "description", "summary"})


@dataclass(frozen=True)
class HandleIndex:
    all: frozenset[str]
    words: frozenset[str]
    context_only: frozenset[str] = frozenset()
    max_word_length: int = 0


_EVIDENCE_PROSE = frozenset({"purpose", "use", "portability", "role", "replaces", "boundary",
                             "function", "reason", "task", "text", "note", "title"})
_EVIDENCE_IDENTITY = frozenset({"name", "namesake", "query", "repository", "source", "source_name",
                                "source_id", "id", "identity_note", "key", "file"})


def _evidence_prose_words(data_dir: Path) -> set[str]:
    """Authored evidence prose counts as template text; identity words stay out (personFree.mjs)."""
    words: set[str] = set()
    for name in ("comparison-evidence.json", "replacement-evidence.json"):
        try:
            doc = json.loads((data_dir / name).read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        prose: list[str] = []
        names: set[str] = set()

        def visit(node, key):
            if isinstance(node, str):
                if key in _EVIDENCE_IDENTITY:
                    names.update(re.findall(r"[a-z0-9]+(?:-[a-z0-9]+)*", node.lower()))
                elif key in _EVIDENCE_PROSE and not re.match(r"https?:", node, re.I):
                    prose.append(node)
            elif isinstance(node, list):
                for item in node:
                    visit(item, key)
            elif isinstance(node, dict):
                for k, v in node.items():
                    visit(v, k)

        visit(doc, "")
        for text in prose:
            words.update(t for t in re.findall(r"[a-z0-9]+(?:-[a-z0-9]+)*", text.lower()) if t not in names)
    return words


@lru_cache(maxsize=1)
def template_words() -> frozenset[str]:
    # Source vocabulary, never registry data: template words need GitHub context.
    root = Path(__file__).resolve().parents[1] / "web" / "src"
    source = {token for path in root.rglob("*")
              if path.suffix in {".astro", ".ts"} and ".test." not in path.name
              for token in re.findall(r"[a-z0-9]+(?:-[a-z0-9]+)*", path.read_text().lower())}
    return frozenset(source | _evidence_prose_words(root / "data"))


def build_handle_index(handles, template_vocabulary=None) -> HandleIndex:
    vocabulary = template_words() if template_vocabulary is None else set(template_vocabulary)
    all_handles: set[str] = set()
    words: set[str] = set()
    context_only: set[str] = set()
    for handle in handles:
        key = str(handle or "").strip().lower()
        if not key:
            continue
        all_handles.add(key)
        # Rule f exempts distinctive template words, not exact short field values.
        if len(key) >= 4 and not key.isdigit():
            (context_only if key in vocabulary else words).add(key)
    return HandleIndex(frozenset(all_handles), frozenset(words), frozenset(context_only),
                       max(map(len, words), default=0))


def handle_hits(text: str, index: HandleIndex) -> list[str]:
    lower = str(text).lower()
    hits: list[str] = []
    seen: set[str] = set()

    def add(handle: str) -> None:
        if handle not in seen:
            seen.add(handle)
            hits.append(handle)

    for match in SLUG.finditer(lower):
        handle = match.group(1)
        if handle not in index.all:
            continue
        context = lower[max(0, match.start() - 11):match.start()]
        if handle in index.words or GITHUB_CONTEXT.search(context):
            add(handle)
    for match in MENTION.finditer(lower):
        handle = match.group(1)
        if handle in index.all:
            add(handle)
    for match in WORD.finditer(lower):
        if match.group(0) in index.words:
            add(match.group(0))
    for pattern in (GH_PROFILE, GH_PAGES, GH_RAW):
        for match in pattern.finditer(lower):
            if match.group(1) in index.all:
                add(match.group(1))
    return hits


def dependency_handle_hits(text: str, index: HandleIndex) -> list[str]:
    # Only dependency values split hyphenated words; prose and repo paths do not.
    decoded = lenient_decoded(text).lower()
    hits = set(handle_hits(text, index)) | set(handle_hits(decoded, index))
    # Decoding can erase a raw token boundary (handle%61 becomes handlea).
    for value in {text.lower(), decoded}:
        exact = value.strip()
        if exact in index.all - index.context_only:
            hits.add(exact)
        for match in DEPENDENCY_WORD.finditer(value):
            parts = match.group(0).split('-')
            for start in range(len(parts)):
                token = ''
                for end in range(start, len(parts)):
                    token += ('-' if end > start else '') + parts[end]
                    if len(token) > index.max_word_length:
                        break
                    if token in index.words:
                        hits.add(token)
    return sorted(hits)


def dependency_field_hits(value, index: HandleIndex, dependency=False) -> list[str]:
    # Parse JSON before selecting deps, never infer dependency context from prose.
    if isinstance(value, str):
        return dependency_handle_hits(decimal_entities_decoded(value), index) if dependency else []
    if isinstance(value, list):
        return sorted({hit for child in value for hit in dependency_field_hits(child, index, dependency)})
    if isinstance(value, dict):
        return sorted({hit for key, child in value.items()
                       for hit in dependency_field_hits(child, index, dependency or key == 'deps')})
    return []


def reveals_handle(text: str | None, index: HandleIndex, classified=None) -> bool:
    if not text:
        return False
    # A whole value equal to a handle reveals it, short or all-digit ones included.
    decoded = lenient_decoded(str(text))
    if decoded.strip().lower() in index.all - index.context_only:
        return True
    return bool(handle_hits(text, index) or handle_hits(decoded, index)
                or (classified and stale_slug_hits(decoded.lower(), classified.stale_paths,
                                                  classified.canonical_paths)))


def compound_tokens(text: str) -> set[str]:
    """Every contiguous run of hyphen-separated components (personFree.mjs compoundTokens).
    Split on single hyphens as dependency_handle_hits does: "a--b" is not the login "a-b".
    A GitHub login never exceeds 39 characters, so longer runs cannot equal one."""
    raw = str(text)
    decoded = decimal_entities_decoded(raw)
    tokens: set[str] = set()
    for value in {raw, decoded, lenient_decoded(raw), lenient_decoded(decoded)}:
        for match in DEPENDENCY_WORD.finditer(value.lower()):
            parts = match.group(0).split("-")
            for start in range(len(parts)):
                token = ""
                for end in range(start, len(parts)):
                    token += ("-" if end > start else "") + parts[end]
                    if len(token) > 39:
                        break
                    if token:
                        tokens.add(token)
    return tokens


def personal_owners(stored: str | None, registry: dict, classified) -> list[str]:
    """Personal accounts that own or owned the repository. A transfer to an
    organization keeps the former personal owner: its login stays in old names."""
    entry = registry.get(stored) if isinstance(stored, str) else None
    paths = [path for path in (stored, entry.get("full_name") if isinstance(entry, dict) else None)
             if isinstance(path, str) and "/" in path]
    owners: list[str] = []
    for path in paths:
        owner = path.split("/")[0].lower()
        if owner in classified.handles and owner not in owners:
            owners.append(owner)
    return owners


def reveals_identity(text, stored, registry: dict, index: HandleIndex, classified) -> bool:
    """personFree.mjs revealsIdentity: a compound name that repeats its own personal
    owner, whatever the login's length. Other people's short logins are not split."""
    if not text:
        return False
    if reveals_handle(text, index, classified):
        return True
    owners = personal_owners(stored, registry, classified)
    if not owners:
        return False
    tokens = compound_tokens(text)
    return any(owner in tokens for owner in owners)


def needs_name_mask(entity: dict, registry: dict, index: HandleIndex, classified) -> bool:
    return any(isinstance(entity.get(key), str)
               and reveals_identity(entity[key], entity.get("github_repo"), registry, index, classified)
               for key in ("name", "slug"))


def private_identities(entity: dict, registry: dict, index: HandleIndex, classified,
                       recorded: bool = False) -> list[str]:
    """The system's own name, slug and repository names that reveal a personal owner.
    A recorded correction keeps the name and slug private after a later transfer."""
    stored = entity.get("github_repo")
    entry = registry.get(stored) if isinstance(stored, str) else None
    repo_names = [path.split("/")[1] for path in
                  (stored, entry.get("full_name") if isinstance(entry, dict) else None)
                  if isinstance(path, str) and "/" in path]
    identities: list[str] = []
    for text in [entity.get("name"), entity.get("slug"), *repo_names]:
        if not isinstance(text, str) or not text.strip():
            continue
        if ((recorded and text in (entity.get("name"), entity.get("slug")))
                or reveals_identity(text, stored, registry, index, classified)):
            key = text.strip().lower()
            if key not in identities:
                identities.append(key)
    return identities


def identity_hits(text, identities) -> list[str]:
    """personFree.mjs identityHits: exact repeats bounded by non-alphanumerics.
    No path is exempt: a canonical organization path that repeats a personal owner
    is not published either (publishes_canonical_path)."""
    if not identities or not isinstance(text, str) or not text:
        return []
    decoded = decimal_entities_decoded(text)
    variants = {value.lower() for value in (text, decoded, lenient_decoded(text), lenient_decoded(decoded))}
    hits: list[str] = []
    for identity in identities:
        for value in variants:
            position = value.find(identity)
            while position >= 0 and identity not in hits:
                before = value[position - 1] if position > 0 else ""
                after = value[position + len(identity)] if position + len(identity) < len(value) else ""
                if not (_ALNUM.fullmatch(before or "-") or _ALNUM.fullmatch(after or "-")):
                    hits.append(identity)
                position = value.find(identity, position + 1)
    return hits


def redact_identity_text(node, identities, stats: dict | None = None):
    """Withhold free text that repeats the private identity (``note`` is dropped)."""
    if not identities:
        return node
    if isinstance(node, list):
        return [redact_identity_text(child, identities, stats) for child in node]
    if not isinstance(node, dict):
        return node
    out = {}
    for key, child in node.items():
        if key in FREE_TEXT_KEYS and isinstance(child, str) and identity_hits(child, identities):
            if stats is not None:
                stats["fields_redacted"] += 1
            if key != "note":
                out[key] = None
            continue
        out[key] = redact_identity_text(child, identities, stats)
    return out


def publishes_canonical_path(stored, registry: dict, index: HandleIndex, classified) -> bool:
    """personFree.mjs publishesCanonicalPath: an organization path is published unless
    it reveals a handle or its repository name repeats a personal owner."""
    entry = registry.get(stored) if isinstance(stored, str) else None
    if not isinstance(entry, dict) or not isinstance(entry.get("full_name"), str) or stored not in classified.public_repos:
        return False
    path = entry["full_name"]
    if reveals_handle(path, index, classified):
        return False
    return not reveals_identity(path.split("/")[1], stored, registry, index, classified)


def owner_component_hits(text, owners) -> list[str]:
    """The repository's own personal owners a dependency value contains as a component,
    whatever the login's length (short and all-digit logins included)."""
    if not owners or not isinstance(text, str) or not text:
        return []
    tokens = compound_tokens(text)
    return [owner for owner in owners if owner in tokens]


def reveals_package(system: str, package: str, index: HandleIndex, classified,
                    stored: str | None = None, registry: dict | None = None) -> bool:
    """personFree.mjs revealsPackage, used for the daily package label and link."""
    owners = personal_owners(stored, registry or {}, classified) if stored else []

    def reveals(text):
        return bool(reveals_handle(text, index, classified) or dependency_handle_hits(text, index)
                    or owner_component_hits(text, owners))
    url = f"https://api.deps.dev/v3alpha/systems/{quote(system, safe='')}/packages/{quote(package, safe='')}"
    return reveals(system) or reveals(package) or bool(dependency_handle_hits(url, index))


def registry_identities(registry: dict, index: HandleIndex, classified) -> list[str]:
    """Repository names that embed a distinctive personal owner as one component.
    The byte guard rejects them anywhere; a short owner's compound name is checked
    per entity instead, so it cannot fail on ordinary prose elsewhere."""
    identities: set[str] = set()
    for stored, entry in registry.items():
        if not isinstance(entry, dict):
            continue
        owners = [owner for owner in personal_owners(stored, registry, classified) if owner in index.words]
        if not owners:
            continue
        for path in (stored, entry.get("full_name")):
            if not isinstance(path, str) or "/" not in path:
                continue
            name = path.split("/")[1].strip().lower()
            if name not in owners and any(owner in compound_tokens(name) for owner in owners):
                identities.add(name)
    return sorted(identities)


_ALNUM = re.compile(r"[a-z0-9]")


def lenient_decoded(text: str) -> str:
    """Percent-decode until stable (at most 3 rounds); malformed sequences stay as is.
    Used by the publication guard so github.com%2Fhandle%2Frepo cannot hide a handle."""
    out = text
    for _ in range(3):
        nxt = unquote(out)
        if nxt == out:
            break
        out = nxt
    return out


def decimal_entities_decoded(text: str) -> str:
    # Match check-dist's Number/FromCharCode coercion even outside Unicode's range.
    def decode(match):
        value = float(match[1])
        return chr(int(value) & 0xFFFF) if math.isfinite(value) else "\0"
    return re.sub(r"&#([0-9]+);", decode, text)


def neutral_name(entity_id: str) -> str:
    return f"System {entity_id}"


def public_package_label(system: str, package: str, index: HandleIndex) -> str:
    if dependency_handle_hits(system, index) or dependency_handle_hits(package, index):
        return "package not shown"
    return f"{system}/{package}"


def _decode_uri_component(value: str) -> str:
    if _BAD_PERCENT.search(value):
        raise ValueError("malformed percent-encoding")
    return unquote(value)


def fully_decoded(value: str) -> str:
    out = value
    for _ in range(3):
        try:
            nxt = _decode_uri_component(out)
        except ValueError:
            break
        if nxt == out:
            break
        out = nxt
    return out.lower()


def is_valid_url(value: str) -> bool:
    if not isinstance(value, str) or not _SCHEME.match(value):
        return False
    try:
        parts = urlsplit(value)
    except ValueError:
        return False
    return bool(parts.netloc)


def is_github_url(value: str) -> bool:
    if not is_valid_url(value):
        return False
    host = (urlsplit(value).hostname or "").lower()
    if host.startswith("www."):
        host = host[4:]
    return host == "github.com"


def safe_user_homepage(homepage: str | None, owner: "str | tuple[str, ...]") -> str | None:
    """web/src/lib/person_free.ts safeUserHomepage. Invalid URLs and any GitHub
    URL (including a percent-encoded one) are dropped, as is a URL whose decoded
    form contains that entity's owner handle."""
    if not homepage:
        return None
    if not is_valid_url(homepage):
        return None
    decoded = fully_decoded(homepage)
    owners = (owner,) if isinstance(owner, str) else tuple(owner)
    if is_github_url(homepage) or is_github_url(decoded) or any(o.lower() in decoded for o in owners if o):
        return None
    return homepage


def _valid_entry(entry: object) -> bool:
    if not isinstance(entry, dict):
        return False
    if entry.get("owner_type") not in {"Organization", "User"}:
        return False
    repo_id = entry.get("repo_id")
    if isinstance(repo_id, bool) or not isinstance(repo_id, int) or repo_id <= 0:
        return False
    full_name = entry.get("full_name")
    return isinstance(full_name, str) and _FULL_NAME.match(full_name) is not None


def apply_project_accounts(registry: dict, accounts: dict) -> dict:
    """Publish a listed User owner like an Organization. The file on disk stays User.

    Canonical owner is ``full_name`` before ``/``, lower-cased. A missing or empty
    accounts map leaves the registry unchanged. Already-Organization entries stay
    as they are, even when the handle is listed.
    """
    if not isinstance(registry, dict) or not isinstance(accounts, dict):
        return registry
    for key, entry in list(registry.items()):
        if not isinstance(entry, dict) or entry.get("owner_type") != "User":
            continue
        full_name = entry.get("full_name")
        if not isinstance(full_name, str) or "/" not in full_name:
            continue
        owner = full_name.split("/", 1)[0].lower()
        if not owner or owner not in accounts:
            continue
        registry[key] = {
            **entry,
            "owner_type": "Organization",
            "github_owner_type": "User",
            "publication_basis": "project_account",
        }
    return registry


def load_project_accounts(repo: Path) -> dict:
    path = repo / "etl" / "project_accounts.json"
    if not path.is_file():
        return {}
    document = json.loads(path.read_text(encoding="utf-8"))
    accounts = document.get("accounts") if isinstance(document, dict) else None
    return accounts if isinstance(accounts, dict) else {}


def load_owner_types(repo: Path, *, project_accounts: bool = True) -> dict:
    """project_accounts=False is the strict projection (every User owner masked), used for a
    deposit that cannot be withdrawn until the project-account decision is re-checked."""
    registry = json.loads((repo / "etl" / "owner_types.json").read_text(encoding="utf-8"))["repos"]
    return apply_project_accounts(registry, load_project_accounts(repo)) if project_accounts else registry


@dataclass(frozen=True)
class RegistryClassification:
    handles: frozenset[str]
    organizations: frozenset[str]
    stale_paths: frozenset[str]
    personal_paths: frozenset[str]
    canonical_paths: frozenset[str]
    public_repos: frozenset[str]


def classify_registry(registry: dict, accounts=(), floor=()) -> RegistryClassification:
    """Rules a-e. Inputs and outputs stay in memory; no identifier store is written."""
    projects = {str(owner).lower() for owner in accounts}
    entries = [(stored, entry) for stored, entry in registry.items()
               if isinstance(entry, dict) and isinstance(entry.get("full_name"), str)]
    organizations = {entry["full_name"].split("/")[0].lower() for _, entry in entries
                     if entry.get("owner_type") == "Organization"} | projects
    handles = {str(owner).strip().lower() for owner in floor if owner}
    for stored, entry in entries:
        current = entry["full_name"].split("/")[0].lower()
        former = stored.split("/")[0].lower()
        if entry.get("owner_type") == "User":
            handles.add(current)
        if former != current:
            handles.add(former)
    handles -= organizations
    stale, personal, canonical, public = set(), set(), set(), set()
    for stored, entry in entries:
        path = entry["full_name"].lower()
        current, former = path.split("/")[0], stored.split("/")[0].lower()
        if current in organizations:
            public.add(stored)
            canonical.add(path)
        if current in handles:
            personal.add(path)
            personal.add(stored.lower())
        if former != current and (former in handles or current in handles):
            stale.add(stored.lower())
            personal.add(stored.lower())
    return RegistryClassification(*(frozenset(s) for s in
        (handles, organizations, stale, personal, canonical, public)))


def load_classification(repo: Path, *, project_accounts: bool = True) -> RegistryClassification:
    floor = json.loads((repo / "web/src/data/person-free-handles.json").read_text(encoding="utf-8"))
    accounts = load_project_accounts(repo) if project_accounts else {}
    # A project account stays public even after its last tracked repository moves.
    return classify_registry(load_owner_types(repo, project_accounts=False), accounts, floor)


def load_handle_index(repo: Path, *, project_accounts: bool = True) -> tuple[HandleIndex, tuple[str, ...]]:
    classified = load_classification(repo, project_accounts=project_accounts)
    return build_handle_index(classified.handles), tuple(sorted(classified.stale_paths))


def stale_slug_hits(text, stale_paths, canonical_paths):
    hits = []
    for slug in stale_paths:
        start = text.find(slug)
        if start < 0:
            continue
        exemptions = [(path, offset) for path in canonical_paths
                      for offset in range(len(path)) if path.startswith(slug, offset)]
        while start >= 0:
            if not any(start >= offset and text.startswith(path, start - offset)
                       for path, offset in exemptions):
                hits.append(slug)
                break
            start = text.find(slug, start + 1)
    return hits


_DIAGNOSTIC_SALT = secrets.token_bytes(32)


def diagnostic(path: str, rule: str, value: str, index=None, classified=None) -> str:
    digest = lambda text: hashlib.sha256(_DIAGNOSTIC_SALT + b"\0" + text.lower().encode()).hexdigest()[:8]
    if (index and reveals_handle(path, index, classified)) or (rule in ('d', 'i') and value.lower() in lenient_decoded(path).lower()):
        path = f"[path:{digest(path)}]"
    return f"{path}: rule={rule} hash={digest(value)}"


def safe_homepage(homepage, stored, entry, classified, index):
    if not homepage:
        return None
    if stored in classified.public_repos and is_github_url(homepage):
        public = publishes_canonical_path(stored, {stored: entry}, index, classified)
        return f"https://github.com/{entry['full_name']}" if public else None
    if not is_valid_url(homepage) or reveals_handle(homepage, index):
        return None
    decoded = lenient_decoded(homepage).lower()
    owners = {stored.split('/')[0].lower(), entry['full_name'].split('/')[0].lower()}
    # Rule f's prose exemption does not apply to the known owner's own homepage.
    if any(owner in decoded for owner in owners & index.all):
        return None
    if stored not in classified.public_repos and (is_github_url(homepage) or is_github_url(decoded)):
        return None
    if stale_slug_hits(decoded, classified.stale_paths, classified.canonical_paths):
        return None
    return homepage


def classification_for(github_repo: str, registry: dict) -> dict:
    entry = registry.get(github_repo)
    if not _valid_entry(entry):
        raise ValueError(diagnostic("registry", "classification", github_repo))
    return entry
