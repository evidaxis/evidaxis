#!/usr/bin/env python3
"""activation_tranche - the weekly card-activation tranche (mechanical, no taste).

Policy (REGISTRY-GROWTH-POLICY-2026-07-21.md, founder decisions of the same day):
  size  n_t = min(P_t, max(10, ceil(0.06 * L_t)))
        L_t = live cards read at a UTC cutoff taken BEFORE the run
        P_t = pending queue length at that same cutoff
  order FORWARD crossings first, then BACKLOG; within each queue current
        GitHub stars DESC, tie-break repository ID ASC
  claim "publication order is a marketing schedule, never a measurement
         verdict; membership is complete and auditable from the manifest"

The two queues implement the policy's "forward crossings take priority from
2026-08-01 so new coverage debt never accumulates". Sorting one merged queue by
stars would bury a fresh 501-star crossing behind the entire backlog and quietly
invert that priority (red-team finding #15, 2026-08-03). Queue membership is
mechanical: the census that admitted a member stamps wave=backlog for the first
stock census and wave=forward for every later one.

Inputs : data/census/<month>/pending-manifest.json (membership, positive-only)
         etl/seeds.json                            (live cards = current members)
Outputs: data/census/<month>/tranches/<date>-tranche.json  (what to activate)
         --apply also appends the tranche members into etl/seeds.json under
         cohort "unassigned-v1" and prints the frontier-manifest command that
         CI requires to pair with any seeds.json change.

Stars are RE-READ LIVE at tranche time (the policy says "current stars"), so the
order reflects the week of publication, not the census month. A member is
skipped only when its own repository id is confirmed gone (HTTP 404/410/451),
archived, or a fork, and that skip is recorded as ``unavailable``. A missing
name, a name that now belongs to another repository, or any answer that decides
nothing (failed batch, 5xx, rate limit, no connection) leaves the member
pending: one lookup must not empty the queue, and ``unavailable`` is not a
permanent census status. A later census that sees the repository live may
admit it again.

Usage:
  python3 collectors/activation_tranche.py --month 2026-08            # dry-run
  python3 collectors/activation_tranche.py --month 2026-08 --apply
"""
from __future__ import annotations

import json
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import gh_http

REPO = Path(__file__).resolve().parent.parent
SEEDS = REPO / "etl" / "seeds.json"
# Same three statuses the weekly preflight treats as "this repository is gone".
_GONE = (404, 410, 451)


def gh_repos_batch(names: list[str]) -> dict[str, dict]:
    """Live stars for the whole pending queue, batched.

    One REST call per member re-read 7,410 members at ~0.35s each: 43 minutes
    to choose ten cards. The queue must be read whole (the policy orders by
    CURRENT stars, not census stars), so the fix is batching, not sampling -
    sampling would let a member that gained stars since the census sort below
    one that lost them, which is precisely the ordering the policy fixes.
    """
    out: dict[str, dict] = {}
    for i in range(0, len(names), 50):
        batch = names[i:i + 50]
        parts = []
        for j, fn in enumerate(batch):
            if "/" not in fn:
                continue
            owner, name = fn.split("/", 1)
            parts.append(
                f'r{j}: repository(owner:"{owner}", name:"{name}") {{'
                f' databaseId nameWithOwner stargazerCount isArchived isFork }}')
        if not parts:
            continue
        p = subprocess.run(
            ["gh", "api", "graphql", "-f",
             "query=query {" + " ".join(parts) + "}"],
            capture_output=True, text=True, timeout=180)
        try:
            data = (json.loads(p.stdout).get("data") or {}) if p.stdout else {}
        except json.JSONDecodeError:
            data = {}
        for j, fn in enumerate(batch):
            node = data.get(f"r{j}")
            if node:
                out[fn] = {"id": node["databaseId"],
                           "full_name": node["nameWithOwner"],
                           "stars": node["stargazerCount"],
                           "archived": node["isArchived"],
                           "fork": node["isFork"]}
        if (i // 50) % 20 == 0:
            print(f"  live stars {i}/{len(names)}", flush=True)
        time.sleep(0.2)
    return out


def gh_repo_by_id(repo_id: int) -> tuple[str, dict | None]:
    """One repository addressed by the id it is tracked by.

    ``gh_http.request`` is the weekly collector's REST path. It runs with an
    App token, with GITHUB_TOKEN, or with no credentials at all, so this does
    not need the Actions-only COLLECT_APP_* environment and does not shell out
    to the ``gh`` CLI the name batch uses. A name batch that returns nothing
    decides nothing about these ids. Only 404, 410 or 451 on the id itself is
    gone; anything else leaves the caller undecided.
    """
    url = f"https://api.github.com/repositories/{repo_id}"
    try:
        status, _headers, body = gh_http.request(url)
    except Exception:
        # Rate limit that could not be waited out, or no connection: not a
        # fact about the repository. The member stays pending.
        return "undecided", None
    if status in _GONE:
        return "gone", None
    if status != 200:
        return "undecided", None
    try:
        node = json.loads(body.decode())
    except (json.JSONDecodeError, UnicodeError, AttributeError):
        return "undecided", None
    info = _rest_info(node)
    # A 200 that describes a different repository is not an observation of
    # this id (the same rule as a by-name answer).
    if info is None or info["id"] != repo_id:
        return "undecided", None
    return "live", info


def _rest_info(node: object) -> dict | None:
    """Map a REST repository object onto the keys ``gh_repos_batch`` returns."""
    if not isinstance(node, dict):
        return None
    repo_id = _as_repo_id(node.get("id"))
    full_name = node.get("full_name")
    stars = node.get("stargazers_count")
    if (repo_id is None or not isinstance(full_name, str) or "/" not in full_name
            or isinstance(stars, bool) or not isinstance(stars, int)
            or not isinstance(node.get("archived"), bool)
            or not isinstance(node.get("fork"), bool)):
        return None
    return {"id": repo_id, "full_name": full_name, "stars": stars,
            "archived": node["archived"], "fork": node["fork"]}


def _as_repo_id(value: object) -> int | None:
    # bool is a subclass of int; True must not become repository 1.
    if isinstance(value, bool) or not isinstance(value, int):
        return None
    return value


def live_card_count() -> int:
    seeds = json.loads(SEEDS.read_text())
    return sum(len(v["entities"]) for v in seeds["verticals"].values())


def _owner_repos() -> dict:
    """Classified ids. The file also keeps retired keys; callers must not
    treat those as live seeds. Absent is normal for a tree that has not
    classified yet."""
    path = REPO / "etl" / "owner_types.json"
    if not path.exists():
        return {}
    repos = json.loads(path.read_text()).get("repos") or {}
    return repos if isinstance(repos, dict) else {}


def _owner_ids_by_key(owners: dict) -> dict[str, int]:
    out: dict[str, int] = {}
    for key, entry in owners.items():
        if not isinstance(key, str) or not isinstance(entry, dict):
            continue
        repo_id = _as_repo_id(entry.get("repo_id"))
        # First spelling wins. GitHub's owner/name match is case-insensitive,
        # and a second spelling of the same key must not change which id we track.
        lowered = key.lower()
        if repo_id is not None and lowered not in out:
            out[lowered] = repo_id
    return out


def _registry_members() -> dict:
    path = REPO / "data" / "registry_ids.json"
    if not path.exists():
        return {}
    members = json.loads(path.read_text()).get("members") or {}
    return members if isinstance(members, dict) else {}


def _registry_id_for(name: str, members: dict) -> int | None:
    """The registry id whose recorded name or canonical alias is this seed.

    Same alias set as before (the recorded key plus ``canonical``). One seed
    gets one id: the entry filed under the seed's own name wins over an entry
    that merely lists the name as its canonical.
    """
    canonical_hit = None
    for recorded, identity in members.items():
        if not isinstance(identity, dict):
            continue
        repo_id = _as_repo_id(identity.get("repo_id"))
        if repo_id is None:
            continue
        if isinstance(recorded, str) and recorded.lower() == name:
            return repo_id
        canonical = identity.get("canonical")
        if (canonical_hit is None and isinstance(canonical, str)
                and canonical.lower() == name):
            canonical_hit = repo_id
    return canonical_hit


def _earliest_activated_ids() -> dict[str, int]:
    """Name -> repo id from the earliest census where that name was activated.

    A later manifest often holds the namesake that reused the name. Taking
    every manifest, which is what this used to do, marked that namesake as
    already seeded and the live system was never added.
    """
    found: dict[str, int] = {}
    root = REPO / "data" / "census"
    if not root.exists():
        return found
    for manifest_path in sorted(root.glob("*/pending-manifest.json")):
        historic = json.loads(manifest_path.read_text())
        for member in historic.get("members") or []:
            if not isinstance(member, dict) or member.get("status") != "activated":
                continue
            full_name = member.get("full_name")
            repo_id = _as_repo_id(member.get("repo_id"))
            if not isinstance(full_name, str) or repo_id is None:
                continue
            found.setdefault(full_name.lower(), repo_id)
    return found


def seeded_repo_ids(seeds: dict) -> set[int]:
    """The repository id each live seed is tracked by, one per seed.

    A system is that id (governance/SEED-RETURNS-2026-12-07.md). The classified
    id wins because owner_types.json is the id the series was measured on; the
    inline id, then registry_ids.json, then the earliest activated census
    member of the same name are fallbacks for cards that predate it. Names
    only locate those records. Retired owner_types keys are not live seeds.
    Paths follow REPO so a test can point them at a fixture tree.
    """
    entities = [
        entity
        for vertical in seeds["verticals"].values()
        for entity in vertical["entities"]
    ]
    classified = _owner_ids_by_key(_owner_repos())
    registry: dict | None = None
    earliest: dict[str, int] | None = None
    repo_ids: set[int] = set()
    for entity in entities:
        name = entity.get("github_repo")
        if not isinstance(name, str):
            continue
        key = name.lower()
        repo_id = classified.get(key)
        if repo_id is None:
            repo_id = _as_repo_id(entity.get("repo_id"))
        if repo_id is None:
            if registry is None:
                registry = _registry_members()
            repo_id = _registry_id_for(key, registry)
        if repo_id is None:
            if earliest is None:
                earliest = _earliest_activated_ids()
            repo_id = earliest.get(key)
        if repo_id is not None:
            repo_ids.add(repo_id)
    return repo_ids


def _live_seed_keys(seeds: dict) -> set[str]:
    return {
        entity["github_repo"].lower()
        for vertical in seeds["verticals"].values()
        for entity in vertical["entities"]
        if isinstance(entity.get("github_repo"), str)
    }


def _row_key(repo_id: int, full_name: str, owners: dict, live_keys: set[str]) -> str:
    """The github_repo string a new row must use.

    The frozen collector derives the entity id from this string. A retired
    owner_types key with this repository id is the row the history already
    hangs on, so a returning system continues that row instead of starting a
    second one under the name it has today.
    """
    for key, entry in owners.items():
        if not isinstance(key, str) or not isinstance(entry, dict):
            continue
        if _as_repo_id(entry.get("repo_id")) != repo_id:
            continue
        if key.lower() in live_keys:
            continue
        return key
    return full_name


def _classify_tranche(ordered: list[dict], size: int, seeds: dict, seeded: set[int],
                      owners: dict) -> tuple[list[dict], list[tuple[dict, str]], list[int]]:
    """Fill a tranche of `size` from the ordered queue; return it, its new rows
    and the key conflicts met on the way.

    A conflict takes no slot: it stays pending with the same stars, so a slot
    spent on it would be spent again by every later run and the members behind
    it would never be reached.

    Kept rows are the ones that will be activated: already seeded, or added
    under a key no other seed uses. A conflict stays pending and is not a
    member of the tranche. Keys are compared case-insensitively, including
    keys claimed earlier in this same tranche.
    """
    live_keys = _live_seed_keys(seeds)
    used = set(live_keys)
    known = set(seeded)
    owner_ids = _owner_ids_by_key(owners)
    kept: list[dict] = []
    additions: list[tuple[dict, str]] = []
    conflicts: list[int] = []
    for member in ordered:
        if len(kept) == size:
            break
        repo_id = member["repo_id"]
        if repo_id in known:
            kept.append(member)
            continue
        key = _row_key(repo_id, member["full_name"], owners, live_keys)
        lowered = key.lower()
        owner_id = owner_ids.get(lowered)
        # The chosen key, not the current name: a returning system may wear a
        # name some other seed already uses, and still continue under its old key.
        if lowered in used or (owner_id is not None and owner_id != repo_id):
            conflicts.append(repo_id)
            continue
        used.add(lowered)
        known.add(repo_id)
        kept.append(member)
        additions.append((member, key))
    return kept, additions, conflicts


def main() -> int:
    args = sys.argv[1:]
    month = (args[args.index("--month") + 1] if "--month" in args
             else datetime.now(timezone.utc).strftime("%Y-%m"))
    apply = "--apply" in args
    size_arg = int(args[args.index("--size") + 1]) if "--size" in args else None
    month_dir = REPO / "data" / "census" / month
    mp = month_dir / "pending-manifest.json"
    if not mp.exists():
        print(f"no pending manifest: {mp}")
        return 2
    manifest = json.loads(mp.read_text())
    pending = [m for m in manifest["members"] if m.get("status") == "pending"]
    live = live_card_count()
    # The geometric +6%/week rate was revoked by
    # governance/GROWTH-POLICY-AMENDMENT-2026-09-20.md: it was a precautionary
    # hypothesis, not a measured limit. A tranche is now sized by what the
    # registry can service, which is a measurement, so the size must be given
    # explicitly and reported with the tranche.
    if size_arg is None:
        print("tranche size is required since the 2026-09-20 amendment: pass --size N "
              "with the figure the capacity dry run supports "
              "(see governance/GROWTH-POLICY-AMENDMENT-2026-09-20.md)")
        return 2
    size = min(size_arg, len(pending))
    print(f"live cards={live} · pending={len(pending)} · tranche size={size} "
          f"(explicit, capacity-bounded; the +6% rate was revoked 2026-09-20)")
    if not pending:
        print("pending queue empty - nothing to activate")
        return 0

    # Re-read live stars for the whole pending queue (order is "current stars").
    # A by-name answer is the member only when it carries the member's id.
    # Otherwise the name belongs to someone else, or the batch failed, and the
    # id itself has to be asked. Overwriting repo_id with the namesake's id
    # is how a live system was skipped and then marked activated.
    print("re-reading live stars for the pending queue ...")
    live_info = gh_repos_batch([m["full_name"] for m in pending])
    refreshed, missing = [], []
    unavailable_ids: set[int] = set()
    undecided_ids: list[int] = []
    for m in pending:
        info = live_info.get(m["full_name"])
        if info is None or info["id"] != m["repo_id"]:
            verdict, info = gh_repo_by_id(m["repo_id"])
            if verdict == "undecided":
                undecided_ids.append(m["repo_id"])
                continue
            if verdict != "live":
                missing.append(m["full_name"])
                unavailable_ids.add(m["repo_id"])
                continue
        if info["archived"] or info["fork"]:
            missing.append(m["full_name"])
            unavailable_ids.add(m["repo_id"])
            continue
        # repo_id stays the member's. full_name is the name the id has now,
        # which is what the new row's name and homepage are taken from.
        refreshed.append({**m, "stars": info["stars"], "full_name": info["full_name"]})

    # TWO queues, not one sorted list. The module header claimed this from the
    # start while the code sorted a single merged queue by stars - a docstring
    # that lies is worse than no docstring, because review reads it as done.
    # Merged, a fresh 501-star forward crossing waits behind thousands of
    # backlog members and the policy's "forward crossings take priority so new
    # coverage debt never accumulates" is inverted in production, forever,
    # since the same code re-runs every week.
    def key(m):
        return (-m["stars"], m["repo_id"])

    forward = sorted([m for m in refreshed if m.get("wave") == "forward"], key=key)
    backlog = sorted([m for m in refreshed if m.get("wave") != "forward"], key=key)
    # Conflicts are known before the record is written, dry-run included:
    # a key that would split an entity id, or collide with a live seed, must
    # not appear as a member the tranche claims to have published.
    seeds = json.loads(SEEDS.read_text())
    seeded = seeded_repo_ids(seeds)
    owners = _owner_repos()
    tranche, additions, key_conflict = _classify_tranche(
        forward + backlog, size, seeds, seeded, owners)
    today = datetime.now(timezone.utc).date().isoformat()
    out_dir = month_dir / "tranches"
    out_dir.mkdir(parents=True, exist_ok=True)
    rec = {
        "@type": "ActivationTranche",
        "date": today,
        "formula": "explicit capacity-bounded size, capped by pending queue "
                   "(the +6%/week rate was revoked 2026-09-20)",
        "live_cards_before": live,
        "pending_before": len(pending),
        "order": "current stars desc, tie repository id asc",
        "disclaimer": ("Order of publication is a marketing schedule, never a "
                       "measurement verdict. Membership is complete from the "
                       "pending manifest; cards index after 4 weekly "
                       "observations."),
        "skipped_unavailable": missing,
        "undecided": undecided_ids,
        "key_conflict": key_conflict,
        "members": tranche,
    }
    out = out_dir / f"{today}-tranche.json"
    out.write_text(json.dumps(rec, ensure_ascii=False, indent=1))
    for m in tranche:
        print(f"  {m['stars']:>7}★  {m['full_name']}")
    if missing:
        print(f"skipped (archived/fork/gone since census): {len(missing)}")
    if undecided_ids:
        print(f"undecided (left pending): {len(undecided_ids)}")
    if key_conflict:
        print(f"key conflict (left pending): {len(key_conflict)}")
    print(f"written: {out}")

    if not apply:
        print("\ndry-run. re-run with --apply to write seeds.json")
        return 0

    vert = seeds["verticals"].setdefault("unassigned-v1", {
        "label": "Unassigned (AI-v1 census)",
        "industry_slug": "ai", "subniche_slug": "unassigned",
        "entities": []})
    added = 0
    for m, github_repo in additions:
        # name and homepage follow the current full_name; github_repo may be
        # the retired key so the entity id stays the one history already uses.
        current = m["full_name"]
        vert["entities"].append({
            "github_repo": github_repo, "entity_type": "repo",
            "repo_id": m["repo_id"],
            "name": current.split("/")[-1],
            "homepage": f"https://github.com/{current}",
            "openalex_work_ids": [],
            "note": f"Admitted by AI-v1 census {month}; axis-2 unresolved.",
        })
        added += 1
    seeds["meta"][f"census_{month}"] = (
        f"{today}: activation tranche of {added} members "
        f"(policy: max(10, 6% of live cards), forward queue then backlog)")
    SEEDS.write_text(json.dumps(seeds, ensure_ascii=False, indent=1))

    # Close the loop on the pending queue. Without this the status stays
    # "pending" forever: next week P_t is unchanged, the same high-star heads
    # are re-selected, apply skips them as already present, added=0, and the
    # backlog never drains while the tranche artifact claims a full activation.
    # The manifest is therefore a LIVING queue; the immutable admission record
    # is census-run.json plus this file's original hash, both already written.
    activated = {m["repo_id"] for m in tranche}
    for member in manifest["members"]:
        if member["repo_id"] in activated:
            member["status"] = "activated"
            member["activated_on"] = today
        elif member["repo_id"] in unavailable_ids:
            member["status"] = "unavailable"
            member["unavailable_on"] = today
    manifest["queue_note"] = (
        "status transitions pending -> activated as weekly tranches publish, "
        "or pending -> unavailable when the repository id is gone, archived, "
        "or a fork; a lookup that decides nothing leaves the member pending; "
        "the frozen admission record is census-run.json and the manifest hash "
        "recorded there at census time")
    mp.write_text(json.dumps(manifest, ensure_ascii=False, indent=1))
    print(f"pending manifest: {len(activated)} marked activated, "
          f"{len(unavailable_ids)} marked unavailable, "
          f"{sum(1 for m in manifest['members'] if m['status'] == 'pending')} "
          f"still pending")

    # CI requires a dated frontier manifest paired with any seeds.json change.
    scan = {
        "method": ("AI-v1 monthly census -> weekly activation tranche "
                   "(mechanical: max(10, 6% live), current stars desc)"),
        "sources": ["github-search-api", "github-graphql"],
        "examined_estimate": rec["pending_before"],
        "candidates": [{"repo": m["full_name"], "cohort": "unassigned-v1",
                        "stars": m["stars"], "axes_observed": "github",
                        "note": "activated from pending manifest"}
                       for m in tranche],
    }
    scan_p = out_dir / f"{today}-frontier-input.json"
    scan_p.write_text(json.dumps(scan, ensure_ascii=False, indent=1))
    print(f"\nseeds.json: +{added} entities")
    print(f"NEXT (CI pairing): python3 collectors/frontier_manifest.py "
          f"--input {scan_p.relative_to(REPO)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
