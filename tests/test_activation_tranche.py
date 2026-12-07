"""Activation closes queue slots and preserves repository identity."""
from __future__ import annotations

import json
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO / "collectors"))

import activation_tranche as activation


def _write_inputs(tmp_path, monkeypatch, members, entities, registry=None):
    month_dir = tmp_path / "data" / "census" / "2026-09"
    month_dir.mkdir(parents=True)
    manifest_path = month_dir / "pending-manifest.json"
    manifest_path.write_text(json.dumps({"members": members}))

    seeds_path = tmp_path / "etl" / "seeds.json"
    seeds_path.parent.mkdir()
    seeds_path.write_text(json.dumps({
        "meta": {},
        "verticals": {
            "existing": {
                "label": "Existing",
                "industry_slug": "ai",
                "subniche_slug": "existing",
                "entities": entities,
            }
        },
    }))
    if registry is not None:
        registry_path = tmp_path / "data" / "registry_ids.json"
        registry_path.write_text(json.dumps({"members": registry}))

    monkeypatch.setattr(activation, "REPO", tmp_path)
    monkeypatch.setattr(activation, "SEEDS", seeds_path)
    monkeypatch.setattr(
        # Since GROWTH-POLICY-AMENDMENT-2026-09-20 the tranche size is explicit:
        # it follows a capacity measurement instead of a percentage of live cards.
        sys, "argv", ["activation_tranche.py", "--month", "2026-09", "--apply", "--size", "50"]
    )
    return manifest_path, seeds_path


def _live(repo_id, full_name, stars):
    return {
        "id": repo_id,
        "full_name": full_name,
        "stars": stars,
        "archived": False,
        "fork": False,
    }


def test_apply_marks_unavailable_and_excludes_terminal_status_from_pending(
        tmp_path, monkeypatch):
    members = [
        {"repo_id": 1, "full_name": "group/ready", "status": "pending"},
        {"repo_id": 2, "full_name": "group/gone", "status": "pending"},
        {
            "repo_id": 3,
            "full_name": "group/already-gone",
            "status": "unavailable",
            "unavailable_on": "2026-08-01",
        },
    ]
    manifest_path, _ = _write_inputs(tmp_path, monkeypatch, members, [])
    monkeypatch.setattr(
        activation,
        "gh_repos_batch",
        lambda _names: {"group/ready": _live(1, "group/ready", 900)},
    )
    # Absent from the batch is not gone. The id is asked on its own.
    monkeypatch.setattr(
        activation, "gh_repo_by_id",
        lambda repo_id: ("gone", None) if repo_id == 2 else ("undecided", None),
    )

    assert activation.main() == 0

    manifest = json.loads(manifest_path.read_text())
    by_id = {member["repo_id"]: member for member in manifest["members"]}
    assert by_id[1]["status"] == "activated"
    assert by_id[2]["status"] == "unavailable"
    assert by_id[2]["unavailable_on"]
    assert by_id[3]["unavailable_on"] == "2026-08-01"
    assert not [member for member in manifest["members"]
                if member["status"] == "pending"]

    tranche_path = next((manifest_path.parent / "tranches").glob(
        "*-tranche.json"
    ))
    tranche = json.loads(tranche_path.read_text())
    assert tranche["pending_before"] == 2
    assert tranche["skipped_unavailable"] == ["group/gone"]


def test_apply_deduplicates_renamed_seed_by_repository_id(tmp_path, monkeypatch):
    members = [
        {"repo_id": 42, "full_name": "new-group/project", "status": "pending"}
    ]
    entities = [{
        "github_repo": "old-group/project",
        "entity_type": "repo",
        "name": "project",
        "openalex_work_ids": [],
    }]
    registry = {
        "old-group/project": {
            "repo_id": 42,
            "canonical": "new-group/project",
            "cohort": "existing",
        }
    }
    manifest_path, seeds_path = _write_inputs(
        tmp_path, monkeypatch, members, entities, registry
    )
    monkeypatch.setattr(
        activation,
        "gh_repos_batch",
        lambda _names: {
            "new-group/project": _live(42, "new-group/project", 800)
        },
    )

    def _not_asked(_repo_id):
        raise AssertionError("by-name id matched; the id must not be asked again")

    monkeypatch.setattr(activation, "gh_repo_by_id", _not_asked)

    assert activation.main() == 0

    seeds = json.loads(seeds_path.read_text())
    repos = [
        entity["github_repo"]
        for vertical in seeds["verticals"].values()
        for entity in vertical["entities"]
    ]
    assert repos == ["old-group/project"]
    manifest = json.loads(manifest_path.read_text())
    assert manifest["members"][0]["status"] == "activated"


def test_missing_size_is_refused_and_names_the_amendment(tmp_path, monkeypatch, capsys):
    """A tranche without an explicit size cannot run: the rate that used to supply
    one was revoked, and silently picking a number would reinstate it."""
    _write_inputs(tmp_path, monkeypatch, [], [])
    monkeypatch.setattr(
        sys, "argv", ["activation_tranche.py", "--month", "2026-09", "--apply"]
    )
    assert activation.main() == 2
    assert "GROWTH-POLICY-AMENDMENT-2026-09-20" in capsys.readouterr().out


def _seeds(entities):
    return {
        "meta": {},
        "verticals": {
            "existing": {
                "label": "Existing",
                "industry_slug": "ai",
                "subniche_slug": "existing",
                "entities": entities,
            }
        },
    }


def test_seeded_repo_ids_is_one_tracked_id_per_live_seed(tmp_path, monkeypatch):
    """A reused name must not contribute the namesake's id.

    October and November each lost a member that way: the pending manifest of
    the new repository was collected by the seed's name and treated as already
    seeded. The id a live seed is tracked by is the classified id, else the
    inline id, else the registry alias, else the earliest activated census.
    """
    monkeypatch.setattr(activation, "REPO", tmp_path)
    (tmp_path / "etl").mkdir()
    (tmp_path / "etl" / "owner_types.json").write_text(json.dumps({"repos": {
        "Group/Classified": {"owner_type": "Organization", "repo_id": 11, "full_name": "Group/Classified"},
        "group/renamed": {"owner_type": "Organization", "repo_id": 5, "full_name": "group/renamed"},
        "group/retired": {"owner_type": "Organization", "repo_id": 99, "full_name": "group/retired"},
    }}))
    (tmp_path / "data").mkdir()
    (tmp_path / "data" / "registry_ids.json").write_text(json.dumps({"members": {
        "group/former": {"repo_id": 3, "canonical": "group/aliased"},
    }}))
    census = tmp_path / "data" / "census"
    for month, members in {
        "2026-07": [
            {"repo_id": 40, "full_name": "group/historic", "status": "pending"},
            {"repo_id": 77, "full_name": "group/classified", "status": "activated"},
            {"repo_id": 33, "full_name": "group/aliased", "status": "activated"},
        ],
        "2026-08": [
            {"repo_id": 4, "full_name": "Group/Historic", "status": "activated"},
            {"repo_id": 6, "full_name": "group/renamed", "status": "activated"},
        ],
        "2026-10": [
            {"repo_id": 44, "full_name": "group/historic", "status": "activated"},
            {"repo_id": 55, "full_name": "group/renamed", "status": "activated"},
        ],
    }.items():
        month_dir = census / month
        month_dir.mkdir(parents=True)
        (month_dir / "pending-manifest.json").write_text(json.dumps({"members": members}))
    seeds = _seeds([
        {"github_repo": "group/classified", "repo_id": 1},
        {"github_repo": "group/inline", "repo_id": 2},
        {"github_repo": "group/aliased"},
        {"github_repo": "group/historic"},
        {"github_repo": "group/renamed"},
    ])

    assert activation.seeded_repo_ids(seeds) == {11, 2, 3, 4, 5}

    (tmp_path / "etl" / "owner_types.json").unlink()
    assert activation.seeded_repo_ids(seeds) == {1, 2, 3, 4, 6}


def test_gh_repo_by_id_reports_live_gone_or_undecided(monkeypatch):
    def request(url, **_kwargs):
        repo_id = int(url.rsplit("/", 1)[-1])
        if repo_id == 10:
            body = json.dumps({
                "id": 10, "full_name": "group/project", "stargazers_count": 7,
                "archived": False, "fork": False,
            }).encode()
            return 200, {}, body
        if repo_id == 11:
            return 404, {}, b""
        if repo_id == 12:
            return 410, {}, b""
        if repo_id == 13:
            return 451, {}, b""
        if repo_id == 14:
            return 500, {}, b""
        if repo_id == 15:
            raise OSError("no connection")
        if repo_id == 16:
            return 200, {}, b"not-json"
        if repo_id == 18:
            return 200, {}, json.dumps({
                "id": 99, "full_name": "group/other", "stargazers_count": 1,
                "archived": False, "fork": False,
            }).encode()
        raise activation.gh_http.RateLimited("rate limit")

    monkeypatch.setattr(activation.gh_http, "request", request)

    assert activation.gh_repo_by_id(10) == ("live", {
        "id": 10, "full_name": "group/project", "stars": 7,
        "archived": False, "fork": False,
    })
    assert activation.gh_repo_by_id(11) == ("gone", None)
    assert activation.gh_repo_by_id(12) == ("gone", None)
    assert activation.gh_repo_by_id(13) == ("gone", None)
    assert activation.gh_repo_by_id(14) == ("undecided", None)
    assert activation.gh_repo_by_id(15) == ("undecided", None)
    assert activation.gh_repo_by_id(16) == ("undecided", None)
    assert activation.gh_repo_by_id(17) == ("undecided", None)
    assert activation.gh_repo_by_id(18) == ("undecided", None)


def test_name_lookup_cannot_replace_the_id_or_fail_a_batch(tmp_path, monkeypatch):
    """A failed batch used to mark all fifty names unavailable, and a reused
    name used to overwrite the member's id with the namesake."""
    members = [
        {"repo_id": 10, "full_name": "group/project", "status": "pending", "wave": "forward"},
        {"repo_id": 11, "full_name": "group/quiet", "status": "pending", "wave": "forward"},
        {"repo_id": 12, "full_name": "group/archived", "status": "pending", "wave": "backlog"},
    ]
    manifest_path, seeds_path = _write_inputs(tmp_path, monkeypatch, members, [])
    monkeypatch.setattr(activation, "gh_repos_batch", lambda _names: {
        "group/project": _live(99, "group/project", 50),
        "group/archived": {**_live(12, "group/archived", 10), "archived": True},
    })

    def by_id(repo_id):
        if repo_id == 10:
            return "live", _live(10, "group/project-next", 80)
        if repo_id == 11:
            return "undecided", None
        raise AssertionError(repo_id)

    monkeypatch.setattr(activation, "gh_repo_by_id", by_id)

    assert activation.main() == 0

    manifest = json.loads(manifest_path.read_text())
    by_id_member = {member["repo_id"]: member for member in manifest["members"]}
    assert by_id_member[10]["repo_id"] == 10
    assert by_id_member[10]["status"] == "activated"
    assert by_id_member[10]["full_name"] == "group/project"
    assert by_id_member[11]["status"] == "pending"
    assert by_id_member[12]["status"] == "unavailable"
    seeds = json.loads(seeds_path.read_text())
    rows = [entity for vertical in seeds["verticals"].values() for entity in vertical["entities"]]
    assert [row["repo_id"] for row in rows] == [10]
    assert rows[0]["github_repo"] == "group/project-next"
    assert rows[0]["name"] == "project-next"
    assert rows[0]["homepage"] == "https://github.com/group/project-next"
    tranche = json.loads(next((manifest_path.parent / "tranches").glob("*-tranche.json")).read_text())
    assert tranche["undecided"] == [11]
    assert tranche["key_conflict"] == []
    assert [member["repo_id"] for member in tranche["members"]] == [10]
    assert tranche["skipped_unavailable"] == ["group/archived"]
    assert 99 not in {entity["repo_id"] for entity in rows}


def test_returning_system_keeps_its_retired_key_and_a_conflict_stays_pending(
        tmp_path, monkeypatch):
    members = [
        {"repo_id": 10, "full_name": "group/project", "status": "pending", "wave": "forward"},
        {"repo_id": 11, "full_name": "group/taken", "status": "pending", "wave": "forward"},
        {"repo_id": 12, "full_name": "group/other", "status": "pending", "wave": "forward"},
        {"repo_id": 13, "full_name": "group/fresh", "status": "pending", "wave": "forward"},
        {"repo_id": 14, "full_name": "Group/Fresh", "status": "pending", "wave": "backlog"},
    ]
    entities = [{
        "github_repo": "group/taken", "entity_type": "repo", "repo_id": 3,
        "name": "taken", "openalex_work_ids": [],
    }]
    manifest_path, seeds_path = _write_inputs(tmp_path, monkeypatch, members, entities)
    (tmp_path / "etl" / "owner_types.json").write_text(json.dumps({"repos": {
        "group/old-project": {
            "owner_type": "Organization", "repo_id": 10, "full_name": "group/old-project",
        },
        "group/other": {"owner_type": "Organization", "repo_id": 8, "full_name": "group/other"},
    }}))
    monkeypatch.setattr(activation, "gh_repos_batch", lambda _names: {
        "group/project": _live(10, "group/project-now", 100),
        "group/taken": _live(11, "group/taken", 90),
        "group/other": _live(12, "group/other", 80),
        "group/fresh": _live(13, "group/fresh", 70),
        "Group/Fresh": _live(14, "Group/Fresh", 60),
    })
    def _not_asked(_repo_id):
        raise AssertionError("ids matched by name")

    monkeypatch.setattr(activation, "gh_repo_by_id", _not_asked)

    assert activation.main() == 0

    seeds = json.loads(seeds_path.read_text())
    rows = [entity for vertical in seeds["verticals"].values() for entity in vertical["entities"]]
    assert [row["github_repo"] for row in rows] == [
        "group/taken", "group/old-project", "group/fresh",
    ]
    returned = rows[1]
    assert returned["repo_id"] == 10
    assert returned["name"] == "project-now"
    assert returned["homepage"] == "https://github.com/group/project-now"
    manifest = json.loads(manifest_path.read_text())
    status = {member["repo_id"]: member["status"] for member in manifest["members"]}
    assert status == {10: "activated", 11: "pending", 12: "pending", 13: "activated", 14: "pending"}
    tranche = json.loads(next((manifest_path.parent / "tranches").glob("*-tranche.json")).read_text())
    assert tranche["key_conflict"] == [11, 12, 14]
    assert [member["repo_id"] for member in tranche["members"]] == [10, 13]


def test_activated_count_covers_only_rows_that_enter_and_a_dry_run_too(
        tmp_path, monkeypatch, capsys):
    members = [
        {"repo_id": 10, "full_name": "group/kept", "status": "pending", "wave": "forward"},
        {"repo_id": 20, "full_name": "group/new", "status": "pending", "wave": "forward"},
        {"repo_id": 30, "full_name": "group/kept", "status": "pending", "wave": "backlog"},
    ]
    entities = [{
        "github_repo": "group/kept", "entity_type": "repo", "repo_id": 10,
        "name": "kept", "openalex_work_ids": [],
    }]
    manifest_path, seeds_path = _write_inputs(tmp_path, monkeypatch, members, entities)
    monkeypatch.setattr(
        sys, "argv", ["activation_tranche.py", "--month", "2026-09", "--size", "50"],
    )
    monkeypatch.setattr(activation, "gh_repos_batch", lambda _names: {
        "group/kept": _live(10, "group/kept", 100),
        "group/new": _live(20, "group/new", 90),
    })
    monkeypatch.setattr(
        activation, "gh_repo_by_id",
        lambda repo_id: ("live", _live(30, "group/kept", 80)) if repo_id == 30 else ("undecided", None),
    )
    before = seeds_path.read_text()

    assert activation.main() == 0

    assert seeds_path.read_text() == before
    assert "seeds.json: +" not in capsys.readouterr().out
    dry = json.loads(next((manifest_path.parent / "tranches").glob("*-tranche.json")).read_text())
    assert [member["repo_id"] for member in dry["members"]] == [10, 20]
    assert dry["key_conflict"] == [30]
    assert all(member["status"] == "pending" for member in json.loads(manifest_path.read_text())["members"])

    monkeypatch.setattr(
        sys, "argv",
        ["activation_tranche.py", "--month", "2026-09", "--apply", "--size", "50"],
    )
    assert activation.main() == 0

    out = capsys.readouterr().out
    assert "seeds.json: +1 entities" in out
    seeds = json.loads(seeds_path.read_text())
    assert "tranche of 1 members" in seeds["meta"]["census_2026-09"]
    rows = [entity for vertical in seeds["verticals"].values() for entity in vertical["entities"]]
    assert sorted(row["repo_id"] for row in rows) == [10, 20]
    status = {member["repo_id"]: member["status"] for member in json.loads(manifest_path.read_text())["members"]}
    assert status == {10: "activated", 20: "activated", 30: "pending"}
    tranche = json.loads(next((manifest_path.parent / "tranches").glob("*-tranche.json")).read_text())
    assert [member["repo_id"] for member in tranche["members"]] == [10, 20]
    frontier = json.loads(next((manifest_path.parent / "tranches").glob("*-frontier-input.json")).read_text())
    assert [candidate["repo"] for candidate in frontier["candidates"]] == ["group/kept", "group/new"]


def test_a_key_conflict_takes_no_slot_in_a_sized_tranche(tmp_path, monkeypatch):
    """A conflict stays pending with the same stars. If it took a slot, every
    later run would pick it first again and the member behind it never enters."""
    members = [
        {"repo_id": 11, "full_name": "group/taken", "status": "pending", "wave": "forward"},
        {"repo_id": 20, "full_name": "group/free", "status": "pending", "wave": "forward"},
    ]
    entities = [{"github_repo": "group/taken", "entity_type": "repo", "repo_id": 3,
                 "name": "taken", "openalex_work_ids": []}]
    manifest_path, seeds_path = _write_inputs(tmp_path, monkeypatch, members, entities)
    monkeypatch.setattr(
        sys, "argv", ["activation_tranche.py", "--month", "2026-09", "--apply", "--size", "1"])
    monkeypatch.setattr(activation, "gh_repos_batch", lambda _names: {
        "group/taken": _live(11, "group/taken", 1000),
        "group/free": _live(20, "group/free", 100),
    })

    assert activation.main() == 0

    status = {m["repo_id"]: m["status"] for m in json.loads(manifest_path.read_text())["members"]}
    assert status == {11: "pending", 20: "activated"}
    rows = json.loads(seeds_path.read_text())["verticals"]["unassigned-v1"]["entities"]
    assert [row["repo_id"] for row in rows] == [20]
