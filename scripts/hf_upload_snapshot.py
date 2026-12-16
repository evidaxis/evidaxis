#!/usr/bin/env python3
"""Upload one snapshot (publication projection) to the HF dataset
`evidaxis/momentum-snapshots`. Stdlib + huggingface-cli (pip install huggingface_hub).

Auth: HF_TOKEN in env or etl/.env. Idempotent: re-upload of the same date overwrites
that date's folder only.

    python3 scripts/hf_upload_snapshot.py [--date YYYY-MM-DD] [--dry-run]

Exit 0 on success, 3 for guard findings, 4 for configuration/projection errors,
5 for upload or public receipt failures; every nonzero exit fails publication.
--dry-run builds the stage and runs the guard. It does not upload and needs no token.
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.request import Request, urlopen

_REPO_ROOT = Path(__file__).resolve().parent.parent
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from scripts.person_free import (
    FREE_TEXT_KEYS,
    classification_for,
    build_handle_index,
    decimal_entities_decoded,
    dependency_handle_hits,
    dependency_field_hits,
    diagnostic,
    load_classification,
    stale_slug_hits,
    safe_homepage,
    handle_hits,
    lenient_decoded,
    load_owner_types,
    identity_hits,
    needs_name_mask,
    neutral_name,
    owner_component_hits,
    personal_owners,
    private_identities,
    publishes_canonical_path,
    redact_identity_text,
    registry_identities,
    reveals_handle,
    reveals_identity,
)

REPO = _REPO_ROOT
SNAPSHOTS = REPO / "data" / "snapshots"
CARD = REPO / "distribution" / "hf" / "README.md"
DATASET = "evidaxis/momentum-snapshots"


def _load_token() -> str:
    tok = os.environ.get("HF_TOKEN", "").strip()
    if not tok:
        env = REPO / "etl" / ".env"
        if env.is_file():
            for line in env.read_text(encoding="utf-8").splitlines():
                m = re.match(r"\s*HF_TOKEN\s*=\s*(\S+)", line)
                if m:
                    tok = m.group(1).strip().strip('"').strip("'")
    return tok


def _redact_free_text(node, index, stats: dict, classified) -> None:
    if isinstance(node, dict):
        for key in list(node.keys()):
            value = node[key]
            if key in FREE_TEXT_KEYS and isinstance(value, str) and reveals_handle(value, index, classified):
                if key == "note":
                    node.pop(key)
                else:
                    node[key] = None
                stats["fields_redacted"] += 1
            else:
                _redact_free_text(value, index, stats, classified)
    elif isinstance(node, list):
        for item in node:
            _redact_free_text(item, index, stats, classified)


def _redact_packages(node, index, stats: dict, classified, dependency=False, owners=()):
    # Every string in deps reaches snapshot bytes, including nested metadata. A deps
    # value that repeats the repository's own personal owner is private whatever its
    # length; outside deps only a whole value that reveals a handle is replaced.
    if dependency and isinstance(node, str) and (dependency_handle_hits(node, index) or reveals_handle(node, index, classified)
                                                 or owner_component_hits(node, owners)):
        stats["fields_redacted"] += 1
        return "package not shown"
    if isinstance(node, dict):
        for key, value in node.items():
            if key == "package" and isinstance(value, str) and reveals_handle(value, index, classified):
                node[key] = "package not shown"
                stats["fields_redacted"] += 1
            else:
                node[key] = _redact_packages(value, index, stats, classified, dependency or key == "deps", owners)
    elif isinstance(node, list):
        for pos, item in enumerate(node):
            node[pos] = _redact_packages(item, index, stats, classified, dependency, owners)
    return node


def _project_entity(entity: dict, registry: dict, index, stats: dict, classified, recorded=False) -> None:
    # Same rule as the site (person_free.ts maskIdentity): a compound name that
    # repeats its own personal owner, or a recorded archive correction.
    identities = private_identities(entity, registry, index, classified, recorded)
    owners = personal_owners(entity.get("github_repo"), registry, classified)
    if identities:
        redacted = redact_identity_text(entity, identities, stats)
        entity.clear()
        entity.update(redacted)
    if recorded or needs_name_mask(entity, registry, index, classified):
        entity_id = entity.get("entity_id")
        if isinstance(entity_id, str) and entity_id:
            entity["name"] = neutral_name(entity_id)
            entity["slug"] = entity_id.lower()
        else:
            entity.pop("name", None)
            entity.pop("slug", None)
        stats["names_neutralized"] += 1
        stats["fields_redacted"] += 1

    github_repo = entity.get("github_repo")
    if github_repo:
        entry = classification_for(github_repo, registry)
        canonical = entry["full_name"]
        repo_name = canonical.split("/", 1)[1]
        # An organization path whose repository name repeats a personal owner is
        # published like a personal one: by reference, without the name.
        if not publishes_canonical_path(github_repo, registry, index, classified):
            hidden = reveals_identity(repo_name, github_repo, registry, index, classified)
            entity["repository"] = {
                "repo_name": None if hidden else repo_name,
                "owner_type": "organization" if github_repo in classified.public_repos else "user",
                "repo_ref": f"gh:{entry['repo_id']}",
            }
            if hidden:
                stats["fields_redacted"] += 1
            entity.pop("github_repo", None)
        else:
            entity["github_repo"] = canonical
        homepage = entity.get("homepage") if isinstance(entity.get("homepage"), str) else None
        safe = safe_homepage(homepage, github_repo, entry, classified, index)
        if homepage and safe is None:
            stats["fields_redacted"] += 1
            entity.pop("homepage", None)
        elif safe:
            entity["homepage"] = safe

    _redact_free_text(entity, index, stats, classified)
    _redact_packages(entity, index, stats, classified, owners=owners)


def project_person_free(snap: dict, *, project_accounts: bool = True) -> dict:
    """Publication projection, same rules as web/src/lib/person_free.ts plus the
    name/slug neutralization applied when the site loads a snapshot.

    User-owned repositories drop ``github_repo`` and any homepage that is a GitHub
    URL or carries that owner's handle. A repository name that is itself a handle
    is omitted. Organization repositories keep the canonical ``full_name`` unless its
    repository name repeats a personal owner (then they publish like a User row), and a
    GitHub homepage is rewritten to that name. A name or slug that reveals a
    handle becomes ``System <entity_id>``. A deps.dev package name that reveals a
    handle becomes ``package not shown``. Free text that reveals a handle is dropped.
    A compound name or slug that repeats its own personal owner (also a former owner
    after a transfer, and a short or numeric login) is neutralized with its repeats in
    free text, and so is every system the site's archive corrections record.
    """
    classified = load_classification(REPO, project_accounts=project_accounts)
    index = build_handle_index(classified.handles)
    registry = load_owner_types(REPO, project_accounts=project_accounts)
    recorded = set(recorded_name_masks().get(snap.get("snapshot_id"), ()))
    out = json.loads(json.dumps(snap))
    stats = {"entities": 0, "names_neutralized": 0, "fields_redacted": 0}
    for entity in out.get("entities", []):
        stats["entities"] += 1
        _project_entity(entity, registry, index, stats, classified, entity.get("entity_id") in recorded)
    project_person_free.last_stats = stats
    return out


def recorded_name_masks() -> dict:
    """Archive corrections by snapshot id (web/scripts/archive-name-masks.mjs). Public
    coordinates only: a later registry cannot reopen a name the site already masked."""
    path = REPO / "web" / "src" / "data" / "archive-name-masks.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}


def _entity_identity_hits(document, registry, index, classified, by_repo_id, entity_repos) -> list[str]:
    """Each published entity, checked against its own private compound identity:
    name, slug and repository name, and every string field repeating it."""
    hits: list[str] = []
    if isinstance(document, list):
        for child in document:
            hits += _entity_identity_hits(child, registry, index, classified, by_repo_id, entity_repos)
        return hits
    if not isinstance(document, dict):
        return hits
    stored = None
    repository = document.get("repository") if isinstance(document.get("repository"), dict) else {}
    ref = repository.get("repo_ref")
    if isinstance(ref, str) and ref.startswith("gh:") and ref[3:].isdigit():
        stored = by_repo_id.get(int(ref[3:]))
    elif isinstance(document.get("github_repo"), str):
        # A public repository is published under its canonical name.
        github_repo = document["github_repo"]
        stored = github_repo if github_repo in registry else by_repo_id.get(github_repo.lower())
    if isinstance(document.get("entity_id"), str) and stored:
        entity_repos[document["entity_id"]] = stored
        probe = {"name": document.get("name"), "slug": document.get("slug"), "github_repo": stored}
        identities = private_identities(probe, registry, index, classified)
        for key in ("name", "slug"):
            if reveals_identity(document.get(key), stored, registry, index, classified):
                hits.append(str(document[key]))
        if reveals_identity(repository.get("repo_name"), stored, registry, index, classified):
            hits.append(str(repository["repo_name"]))
        # github_repo included: no canonical path is exempt from a compound name.
        for key, value in _strings(document):
            if key not in ("name", "slug"):
                hits += identity_hits(value, identities)
        return hits
    for child in document.values():
        hits += _entity_identity_hits(child, registry, index, classified, by_repo_id, entity_repos)
    return hits


def _strings(node, key=None):
    if isinstance(node, str):
        yield key, node
    elif isinstance(node, list):
        for child in node:
            yield from _strings(child, key)
    elif isinstance(node, dict):
        for child_key, child in node.items():
            yield from _strings(child, child_key)


def entities_csv(snap: dict, path: Path) -> None:
    rows = []
    for e in snap.get("entities", []):
        ax = e.get("axes", {})
        rows.append({
            "entity_id": e.get("entity_id"), "name": e.get("name"),
            "cohort": e.get("cohort"), "status": e.get("status"),
            "momentum": e.get("momentum"),
            "velocity_z": (ax.get("github_commit_velocity") or {}).get("cohort_z"),
            "citation_z": (ax.get("openalex_citation_momentum") or {}).get("cohort_z"),
            "claim_urn": f"urn:evidaxis:claim:{e.get('entity_id')}:"
                         f"{snap.get('methodology_version')}:{snap.get('snapshot_date')}",
        })
    with path.open("w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)


def _person_free_hits(folder: Path, *, project_accounts: bool = True) -> list[str]:
    """Fail-closed scan of the staged upload. Handle matching is exact
    (scripts/person_free.py). Moved repositories also reject the exact stale
    ``owner/repo`` path."""
    classified = load_classification(REPO, project_accounts=project_accounts)
    index = build_handle_index(classified.handles)
    registry = load_owner_types(REPO, project_accounts=project_accounts)
    # Published entities name their repository by gh:<repo_id> or canonical name.
    by_repo_id: dict = {}
    for stored, entry in registry.items():
        if isinstance(entry, dict) and isinstance(entry.get("repo_id"), int):
            by_repo_id[entry["repo_id"]] = stored
            if isinstance(entry.get("full_name"), str):
                by_repo_id[entry["full_name"].lower()] = stored
    compound = registry_identities(registry, index, classified)
    entity_repos: dict[str, str] = {}
    hits: list[str] = []
    files = sorted(path for path in folder.rglob("*") if path.is_file())
    # JSON first: CSV rows are checked against the systems the JSON publishes.
    files.sort(key=lambda path: path.suffix != ".json")
    for path in files:
        if not path.is_file():
            continue
        relative = path.relative_to(folder).as_posix()
        raw = path.read_text(encoding="utf-8", errors="replace")
        blob = raw + "\n" + relative
        variants = [blob, lenient_decoded(blob),
                    re.sub(r"\\u([0-9a-fA-F]{4})", lambda m: chr(int(m[1], 16)), blob),
                    decimal_entities_decoded(blob)]
        body = "\n".join(variants).lower()
        for handle in sorted(set(handle_hits(body, index))):
            hits.append(diagnostic(relative, "f", handle, index, classified))
        if path.suffix == '.json':
            try:
                document = json.loads(raw)
            except ValueError:
                document = None  # Non-JSON bytes still receive the general scan above.
            for handle in dependency_field_hits(document, index):
                hits.append(diagnostic(relative, "g", handle, index, classified))
            for identity in sorted(set(_entity_identity_hits(document, registry, index, classified,
                                                             by_repo_id, entity_repos))):
                hits.append(diagnostic(relative, "i", identity, index, classified))
        if path.suffix == '.csv':
            for row in csv.DictReader(raw.splitlines()):
                stored = entity_repos.get(row.get("entity_id") or "")
                for key in ("name", "slug"):
                    if stored and reveals_identity(row.get(key), stored, registry, index, classified):
                        hits.append(diagnostic(relative, "i", row[key], index, classified))
        for identity in sorted(set(identity_hits(body, compound))):
            hits.append(diagnostic(relative, "i", identity, index, classified))
        for stale in sorted(stale_slug_hits(body, classified.stale_paths, classified.canonical_paths)):
            hits.append(diagnostic(relative, "d", stale, index, classified))
    return hits


def _assert_person_free(folder: Path) -> None:
    hits = _person_free_hits(folder)
    if hits:
        exc = SystemExit(f"PERSON-FREE ABORT — handle leak in staged upload: {hits}")
        exc.code = 3
        raise exc


def _summary(date: str, stats: dict, guard_hits: int) -> str:
    return (
        f"dry-run {date}: entities={stats['entities']} "
        f"names_neutralized={stats['names_neutralized']} "
        f"fields_redacted={stats['fields_redacted']} guard_hits={guard_hits}"
    )


def verify_public_upload(stage: Path) -> None:
    """Read the public projection, not raw archive bytes or an upload acknowledgement."""
    for name in ("snapshot.json", "entities.csv"):
        request = Request(f"https://huggingface.co/datasets/{DATASET}/resolve/main/{stage.name}/{name}",
                          headers={"Cache-Control": "no-cache"})
        # Bound a new receipt read; an unavailable mirror is a failed delivery.
        with urlopen(request, timeout=30) as response:
            if response.read() != (stage / name).read_bytes():
                raise ValueError(f"HF public content differs: {name}")


def snapshot_card(date: str) -> str:
    """Point the viewer at this upload without maintaining the template weekly."""
    card, count = re.subn(r'(?m)^(        path: )"\d{4}-\d{2}-\d{2}/entities\.csv"$',
                         rf'\g<1>"{date}/entities.csv"', CARD.read_text(encoding="utf-8"), count=1)
    if count != 1:
        raise ValueError("dataset card must declare a dated entities.csv path")
    return card


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--date", default=None)
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--stage-dir", type=Path, help="Retain dry-run publication bytes for an independent oracle")
    args = ap.parse_args(argv)
    if args.stage_dir is not None and not args.dry_run:
        ap.error("--stage-dir requires --dry-run")
    date = args.date or sorted(p.name for p in SNAPSHOTS.iterdir() if p.is_dir())[-1]
    src = SNAPSHOTS / date
    if not (src / "snapshot.json").is_file():
        print(f"no snapshot at {src}")
        return 4
    tok = ""
    cli_name = ""
    if not args.dry_run:
        tok = _load_token()
        if not tok:
            print("HF_TOKEN missing (env or etl/.env) — cannot upload")
            return 4
        # huggingface_hub >=1.0 ships the `hf` CLI; `huggingface-cli upload` is deprecated
        # and fails on recent versions. Prefer `hf`, fall back to the legacy name.
        cli = shutil.which("hf") or shutil.which("huggingface-cli")
        if not cli:
            print("hf CLI not found: pip install -U huggingface_hub")
            return 4
        cli_name = Path(cli).name

    try:
        snap = project_person_free(json.loads((src / "snapshot.json").read_text(encoding="utf-8")))
    except (OSError, ValueError, json.JSONDecodeError, KeyError) as exc:
        print(exc)  # projection or classification failure: never a silent warning
        return 4
    stats = project_person_free.last_stats
    with tempfile.TemporaryDirectory() as td:
        stage = Path(td) / date
        stage.mkdir()
        (stage / "snapshot.json").write_text(json.dumps(snap, indent=1, ensure_ascii=False),
                                             encoding="utf-8")
        entities_csv(snap, stage / "entities.csv")
        # NOTE: manifest.json / provenance.json are NOT mirrored — they carry the RAW
        # capture layer (github_repos list with personal slugs). The verification chain
        # lives in the canonical git/Zenodo archive (see README). HF = publication
        # projection only: projected snapshot.json + entities.csv.
        (Path(td) / "README.md").write_text(snapshot_card(date), encoding="utf-8")
        # Retain the exact tested bytes even when the publication guard rejects them.
        if args.stage_dir is not None:
            shutil.copytree(td, args.stage_dir)
        hits = _person_free_hits(stage.parent)
        if args.dry_run or hits:
            print(_summary(date, stats, len(hits)))
        if hits:
            print(f"PERSON-FREE ABORT — handle leak in staged upload: {hits}", file=sys.stderr)
            return 3
        if args.dry_run:
            return 0
        env = dict(os.environ, HF_TOKEN=tok)
        for upload_args in ([str(stage), date], [str(Path(td) / "README.md"), "README.md"]):
            result = subprocess.run([cli_name, "upload", DATASET, *upload_args,
                                     "--repo-type", "dataset"], env=env)
            if result.returncode != 0:
                print("upload failed")
                return 5
            # Only the dated data upload changes the release fact. Expose that
            # event before the card/readback, so later failures can retract it.
            if upload_args[1] == date and os.environ.get("GITHUB_OUTPUT"):
                with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
                    output.write("published=true\n")
        try:
            verify_public_upload(stage)
        except (OSError, ValueError):
            print("HF public content receipt failed")
            return 5
    print(f"uploaded {date} + card to hf.co/datasets/{DATASET}")
    return 0


if __name__ == "__main__":
    # Exit codes: 0 ok · 5 upload/network/receipt failure · 3 person-free
    # abort · 4 classification/projection/configuration failure · 2 usage error. Python's
    # own crash code (1, e.g. an import error) therefore also fails CI, never warns.
    try:
        sys.exit(main())
    except SystemExit:
        raise
    except Exception as exc:  # an unexpected crash must not read as a network warning
        print(f"{type(exc).__name__}: {exc}", file=sys.stderr)
        sys.exit(4)
