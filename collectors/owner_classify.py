#!/usr/bin/env python3
"""Classify canonical GitHub repository ownership for publication policy."""
from __future__ import annotations

import argparse
import json
import os
import sys
import tempfile
import time
import urllib.request
from pathlib import Path
from typing import Any, Callable

REPO = Path(__file__).resolve().parent.parent
if str(REPO / "collectors") not in sys.path:
    sys.path.insert(0, str(REPO / "collectors"))
ID_MAP_PATH = REPO / "etl/id_map.json"
CACHE_PATH = REPO / "etl/owner_types.json"
# User -> Organization transitions waiting for the confirmation procedure (owner stays masked)
PENDING_FILE = "owner_transitions_pending.json"
SCHEMA_VERSION = "owner_types_1"
ALLOWED_FIELDS = {"owner_type", "repo_id", "full_name"}
ALLOWED_TYPES = {"Organization", "User"}
GITHUB_API = "https://api.github.com/repos/{repo}"


def _read_json(path: Path) -> Any:
    return json.loads(path.read_text())


def verify_cache(id_map: dict[str, str], cache: Any) -> list[str]:
    errors: list[str] = []
    if (
        not isinstance(cache, dict)
        or set(cache) != {"schema_version", "repos"}
        or cache.get("schema_version") != SCHEMA_VERSION
    ):
        return [f"cache schema_version must be {SCHEMA_VERSION}"]
    repos = cache.get("repos")
    if not isinstance(repos, dict):
        return ["cache repos must be an object"]
    # Every current repository must be classified. Extra keys are departed seeds
    # (deleted on GitHub, no longer in id_map) whose archived cards still render;
    # refresh() only ever carries them over from the previous cache.
    missing = sorted(set(id_map) - set(repos))
    if missing:
        errors.append(f"cache coverage mismatch; missing={missing}")
    for repo, entry in repos.items():
        if not isinstance(entry, dict) or set(entry) != ALLOWED_FIELDS:
            errors.append(f"{repo}: fields must be {sorted(ALLOWED_FIELDS)}")
            continue
        if entry.get("owner_type") not in ALLOWED_TYPES:
            errors.append(f"{repo}: owner_type must be Organization or User")
        repo_id = entry.get("repo_id")
        if not isinstance(repo_id, int) or isinstance(repo_id, bool) or repo_id <= 0:
            errors.append(f"{repo}: repo_id must be a positive integer")
        full_name = entry.get("full_name")
        if not isinstance(full_name, str) or len(full_name.split("/")) != 2 or not all(full_name.split("/")):
            errors.append(f"{repo}: full_name must be owner/repository")
    return errors


def fetch_classification(
    repo: str,
    token: str,
    opener: Callable[..., Any] = urllib.request.urlopen,
) -> dict[str, Any]:
    headers = {
        "User-Agent": "evidaxis-owner-classifier",
        "Accept": "application/vnd.github+json",
        "Authorization": f"Bearer {token}",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    request = urllib.request.Request(GITHUB_API.format(repo=repo), headers=headers)
    with opener(request, timeout=40) as response:
        payload = json.loads(response.read())
    return classification_from_payload(repo, payload)


def classification_from_payload(repo: str, payload: dict[str, Any]) -> dict[str, Any]:
    owner = payload.get("owner")
    owner_type = owner.get("type") if isinstance(owner, dict) else None
    repo_id = payload.get("id")
    full_name = payload.get("full_name")
    if owner_type not in ALLOWED_TYPES:
        raise ValueError(f"{repo}: GitHub owner.type is not supported: {owner_type!r}")
    if not isinstance(repo_id, int) or isinstance(repo_id, bool) or repo_id <= 0:
        raise ValueError(f"{repo}: GitHub repository id is unavailable")
    if not isinstance(full_name, str) or len(full_name.split("/")) != 2 or not all(full_name.split("/")):
        raise ValueError(f"{repo}: GitHub canonical full_name is malformed")
    return {"owner_type": owner_type, "repo_id": repo_id, "full_name": full_name}


def classification_from_graphql(repo: str, node: dict[str, Any]) -> dict[str, Any]:
    """The same three fields from a gh_graphql cache node (owner __typename)."""
    return classification_from_payload(repo, {
        "id": node.get("databaseId"),
        "full_name": node.get("nameWithOwner"),
        "owner": {"type": node.get("owner_type")},
    })


def _rest_classification(repo: str, repo_id: int | None = None) -> dict[str, Any]:
    """REST fallback through the shared GitHub path (auth header, rate-limit waits).

    By repository id when it is known: the old name of a moved repository can be
    another project."""
    import gh_graphql
    import gh_http

    url = gh_graphql.by_id_url(repo, repo_id) if repo_id else GITHUB_API.format(repo=repo)

    last: int | str = 0
    for attempt in range(4):
        try:
            status, _headers, body = gh_http.request(url, headers={
                "User-Agent": "evidaxis-owner-classifier", "X-GitHub-Api-Version": "2022-11-28"})
        except OSError as exc:  # URLError / timeout / reset: transient transport, retry
            last = type(exc).__name__
            time.sleep(2 ** attempt)
            continue
        if status == 200:
            return classification_from_payload(repo, json.loads(body))
        last = status
        if status < 500:
            break
        time.sleep(2 ** attempt)
    raise RuntimeError(f"{repo}: GitHub REST answered {last}")


def graphql_fetcher(repos: list[str]) -> Callable[[str, str], dict[str, Any]]:
    """Fetcher for refresh(): GraphQL cache/batch first, REST only for misses."""
    import gh_graphql

    try:
        meta = gh_graphql.load_cache()
    except Exception:
        meta = {}
    missing = [repo for repo in repos if repo.lower() not in meta]
    if missing:
        meta.update(gh_graphql.prefetch(missing))
    ids = gh_graphql.tracked_ids()
    stats = {"graphql": 0, "rest": 0}

    def fetch(repo: str, _token: str) -> dict[str, Any]:
        node, repo_id = meta.get(repo.lower()), ids.get(repo.lower())
        if node and repo_id in (None, node["databaseId"]):
            stats["graphql"] += 1
            return classification_from_graphql(repo, node)
        stats["rest"] += 1
        return _rest_classification(repo, repo_id)

    fetch.stats = stats  # type: ignore[attr-defined]
    return fetch


def _atomic_write(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", dir=path.parent, prefix=path.name + ".", delete=False) as tmp:
        json.dump(payload, tmp, indent=2, sort_keys=True)
        tmp.write("\n")
        temp_path = Path(tmp.name)
    os.replace(temp_path, path)


def refresh(
    id_map_path: Path = ID_MAP_PATH,
    cache_path: Path = CACHE_PATH,
    token: str | None = None,
    fetcher: Callable[[str, str], dict[str, Any]] = fetch_classification,
    pending_path: Path | None = None,
) -> bool:
    id_map = _read_json(id_map_path)
    old_cache = _read_json(cache_path) if cache_path.exists() else {"schema_version": SCHEMA_VERSION, "repos": {}}
    if not token:
        print("owner classification refresh skipped: GITHUB_TOKEN is unavailable; existing cache retained", file=sys.stderr)
        return False

    pending_path = pending_path or cache_path.parent / PENDING_FILE
    pending = _read_json(pending_path) if pending_path.exists() else {}
    old_repos = old_cache.get("repos", {}) if isinstance(old_cache, dict) else {}
    refreshed: dict[str, dict[str, Any]] = {}
    for repo in id_map:
        entry = fetcher(repo, token)
        old_entry = old_repos.get(repo, {})
        if isinstance(old_entry, dict) and isinstance(old_entry.get("repo_id"), int) and old_entry["repo_id"] != entry["repo_id"]:
            raise RuntimeError(f"{repo}: GitHub repository identity does not match the cached repo_id")
        if old_entry.get("owner_type") == "User" and entry["owner_type"] == "Organization":
            # Publishing an owner that used to be a person needs the confirmation procedure
            # (governance/OWNER-TRANSFER-2026-10-03.md). Until then the owner stays masked:
            # keep the User entry and queue the transition, but do not cost the week's
            # snapshot (2026-10-03: two such stops, each after ~2 h of collection).
            if pending.get(repo, {}).get("new_full_name") != entry["full_name"]:
                pending[repo] = {"old_full_name": old_entry.get("full_name"), "new_full_name": entry["full_name"],
                                 "repo_id": entry["repo_id"],
                                 "detected_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
            print(f"::warning::{repo}: User to Organization transition to {entry['full_name']} queued in "
                  f"{pending_path.name}; the owner stays masked until confirmed", file=sys.stderr)
            refreshed[repo] = old_entry
            continue
        pending.pop(repo, None)
        refreshed[repo] = entry
    # A seed removed from id_map (e.g. its repository is gone on GitHub) keeps its
    # last confirmed classification: archived snapshots still publish its card, and
    # the site fails closed on an unclassified owner (2026-10-03 deploy stop).
    for repo, old_entry in old_repos.items():
        if repo not in refreshed and isinstance(old_entry, dict):
            refreshed[repo] = old_entry
    payload = {"schema_version": SCHEMA_VERSION, "repos": refreshed}
    errors = verify_cache(id_map, payload)
    if errors:
        raise ValueError("; ".join(errors))
    _atomic_write(cache_path, payload)
    pending = {repo: item for repo, item in pending.items() if repo in id_map}
    if pending or pending_path.exists():
        _atomic_write(pending_path, pending)
    return True


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify", action="store_true", help="validate cache coverage and schema without network access")
    args = parser.parse_args(argv)
    id_map = _read_json(ID_MAP_PATH)
    if args.verify:
        cache = _read_json(CACHE_PATH)
        errors = verify_cache(id_map, cache)
        if errors:
            for error in errors:
                print(error, file=sys.stderr)
            return 1
        print(f"owner classification cache verified: {len(id_map)} repositories")
        return 0
    # Review 2026-07-10: an explicit refresh that could not refresh must fail loudly —
    # a silent success would let a stale Organization label survive a transfer to a
    # personal account (fail-closed at the seam).
    import gh_auth

    token = gh_auth.token()   # GitHub App installation token when configured, else GITHUB_TOKEN
    if not token:
        return 0 if refresh(token=None) else 1
    fetcher = graphql_fetcher(list(id_map))
    ok = refresh(token=token, fetcher=fetcher)
    print(f"owner classification: {fetcher.stats['graphql']} from GraphQL, {fetcher.stats['rest']} via REST")  # type: ignore[attr-defined]
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
