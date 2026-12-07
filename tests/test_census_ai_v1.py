"""AI-v1 publication preserves qualification provenance and aggregate sensors."""
from __future__ import annotations

import hashlib
import json
import sys
import urllib.error
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO / "collectors"))

import census_ai_v1 as census


def _raw_row(repo_id, name, description, stars=1_000, topics=None):
    return {
        "id": repo_id,
        "full_name": f"systems/{name}",
        "stargazers_count": stars,
        "created_at": "2020-01-01T00:00:00Z",
        "pushed_at": "2026-08-03T00:00:00Z",
        "language": "Python",
        "description": description,
        "topics": topics or [],
        "license": "MIT",
    }


def _deep_row(row, *, readme="", manifests=None):
    return {
        "full_name": row["full_name"],
        "id": row["id"],
        "isFork": False,
        "isArchived": False,
        "license": "MIT",
        "language": "Python",
        "releases": 1,
        "commit_oid": f"oid-{row['id']}",
        "commits365": 1,
        "commits90": 1,
        "readme": readme,
        "manifests": manifests or {},
    }


def _emit_artifacts(tmp_path, monkeypatch):
    month_dir = tmp_path / "2026-08"
    month_dir.mkdir()
    description = "Inference server for model workloads"
    readme = "An AI assistant application."
    dependency_line = "torch>=2.0  # runtime framework"
    rows = [
        _raw_row(101, "serving-core", description, stars=1_004),
        _raw_row(102, "application-core", "General purpose software", stars=1_003),
        _raw_row(103, "training-core", "General purpose software", stars=1_002),
        _raw_row(104, "vision-core", "OCR pipeline", stars=1_001),
        _raw_row(105, "awesome-index", "AI assistant index", stars=1_000),
    ]
    deep = [
        _deep_row(rows[0]),
        _deep_row(rows[1], readme=readme),
        _deep_row(
            rows[2], manifests={"requirements.txt": dependency_line + "\n"}
        ),
        _deep_row(rows[3]),
    ]
    (month_dir / "raw-500plus-complete.json").write_text(
        json.dumps({"collected": len(rows)})
    )
    (month_dir / "raw-500plus.jsonl").write_text(
        "".join(json.dumps(row) + "\n" for row in rows)
    )
    (month_dir / "deepcheck.jsonl").write_text(
        "".join(json.dumps(row) + "\n" for row in deep)
    )
    monkeypatch.setattr(census, "registry_ids", lambda: {})
    monkeypatch.setattr(
        census, "previous_qualification_dates", lambda _month_dir: {104: "2026-07-01"}
    )

    census.emit(month_dir)
    manifest = json.loads((month_dir / "pending-manifest.json").read_text())
    run = json.loads((month_dir / "census-run.json").read_text())
    return manifest, run, description, readme, dependency_line


def test_members_anchor_qualification_text_date_and_executor(tmp_path, monkeypatch):
    manifest, run, description, *_ = _emit_artifacts(
        tmp_path, monkeypatch
    )
    members = {member["repo_id"]: member for member in manifest["members"]}
    census_date = run["run_at"][:10]

    assert members[101]["qualifying_text_sha256"] == census.sha256_text(
        f"serving-core {description}"
    )
    assert members[104]["qualifying_text_sha256"] == census.sha256_text(
        "vision-core OCR pipeline"
    )
    assert members[104]["first_qualified_on"] == "2026-07-01"
    assert members[101]["first_qualified_on"] == census_date
    assert "pre-qualification history" in run["qualification_history_note"]
    assert "always declared an AI identity" in run["qualification_history_note"]

    executor_hash = hashlib.sha256(census.EXECUTOR_SRC.read_bytes()).hexdigest()
    for artifact in (manifest, run):
        assert artifact["executor_sha256"] == executor_hash
        assert artifact["governance_act_sha256"] == census.sha256(census.ACT)
        assert artifact["scope_module_sha256"] == census.sha256(census.SCOPE_SRC)


def test_strata_are_frozen_mechanical_and_published(tmp_path, monkeypatch):
    manifest, run, *_ = _emit_artifacts(tmp_path, monkeypatch)
    members = {member["repo_id"]: member for member in manifest["members"]}

    assert members[101]["stratum"] == "model-infrastructure"
    assert members[104]["stratum"] == "other-declared"
    assert run["strata_counts"] == {
        "model-infrastructure": 1,
        "declared-application": 0,
        "other-declared": 1,
    }
    with pytest.raises(TypeError):
        census.STRATUM_BY_SIGNAL["new-signal"] = "other-declared"


def test_channel_attribution_splits_all_and_new_qualifications(tmp_path, monkeypatch):
    _, run, *_ = _emit_artifacts(tmp_path, monkeypatch)

    all_admitted = run["channel_attribution"]["all_admitted"]
    first_qualified = run["channel_attribution"][
        "first_qualified_on_this_census"
    ]
    assert all_admitted["storefront"] == 2
    assert sum(all_admitted.values()) == 2
    assert first_qualified["storefront"] == 1
    assert sum(first_qualified.values()) == 1
    every_channel = [
        {"admitted_by": channel, "first_qualified_on": "2026-08-03"}
        for channel in census.CHANNELS
    ]
    split = census.channel_attribution(every_channel, "2026-08-03")
    assert split["all_admitted"] == dict.fromkeys(census.CHANNELS, 1)
    assert split["first_qualified_on_this_census"] == dict.fromkeys(
        census.CHANNELS, 1
    )


def test_blocklist_rows_and_tokens_are_counted_without_names(tmp_path, monkeypatch):
    _, run, *_ = _emit_artifacts(tmp_path, monkeypatch)

    assert run["aggregate"]["blocked_nonsystem"] == 1
    assert run["blocklist_token_histogram"] == {"awesome": 1}
    assert "awesome-index" not in json.dumps(run["blocklist_token_histogram"])

    rows = [
        _raw_row(201, "tutorial-model", None),
        _raw_row(202, "runtime", "An awesome AI assistant"),
        _raw_row(203, "ordinary", None),
    ]
    histogram = {}
    candidates = census.candidates_of(rows, histogram)
    assert [row["id"] for row in candidates] == [203]
    assert histogram == {"tutorial": 1, "awesome": 1}


class _ReadmeResponse:
    def __init__(self, body):
        self.body = body

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def read(self):
        return self.body


def test_readme_prefix_tries_extended_names_and_keeps_ranged_request(monkeypatch):
    requests = []

    def open_readme(request, timeout):
        requests.append(request)
        if request.full_url.endswith("/docs/README.md"):
            return _ReadmeResponse(b"AI system")
        raise urllib.error.HTTPError(request.full_url, 404, "missing", {}, None)

    monkeypatch.setattr(census.urllib.request, "urlopen", open_readme)

    assert census.readme_prefix("group/project") == "AI system"
    assert [request.full_url.rsplit("/HEAD/", 1)[1] for request in requests] == list(
        census.README_NAMES
    )
    assert {request.get_header("Range") for request in requests} == {
        f"bytes=0-{census.README_PREFIX}"
    }


def test_readme_prefix_rejects_non_utf8_text(monkeypatch):
    monkeypatch.setattr(
        census.urllib.request,
        "urlopen",
        lambda _request, timeout: _ReadmeResponse(b"\xff\xfe"),
    )

    assert census.readme_prefix("group/project") == ""


def test_deepcheck_records_repository_without_default_branch(tmp_path, monkeypatch):
    node = {
        "databaseId": 7,
        "nameWithOwner": "group/empty",
        "isFork": False,
        "isArchived": False,
        "licenseInfo": {"spdxId": None},
        "primaryLanguage": None,
        "defaultBranchRef": None,
        "releases": {"totalCount": 0},
    }
    monkeypatch.setattr(
        census, "gh_graphql",
        lambda _query, attempts=8: ({"r0": node}, True),
    )
    monkeypatch.setattr(
        census, "readme_batch", lambda names: dict.fromkeys(names, "")
    )
    monkeypatch.setattr(census.time, "sleep", lambda _seconds: None)
    output = tmp_path / "deepcheck.jsonl"

    census.deepcheck([{"id": 7, "full_name": "group/empty"}], output)

    recorded = json.loads(output.read_text())
    assert recorded["no_default_branch"] is True
    assert recorded["commit_oid"] is None


def _finalize_fixture(tmp_path, monkeypatch, month, *, members):
    monkeypatch.setattr(census, "REPO", tmp_path)

    def fake_emit(month_dir):
        (month_dir / "pending-manifest.json").write_text(
            json.dumps({"members": members})
        )
        (month_dir / "census-run.json").write_text(json.dumps({
            "aggregate": {"no_velocity": 1},
            "pending_manifest_sha256": "stale",
        }))
        (month_dir / "deepcheck.jsonl").write_text(
            json.dumps({"id": 7, "no_default_branch": True}) + "\n"
        )

    monkeypatch.setattr(census, "emit", fake_emit)
    monkeypatch.setattr(
        sys, "argv", ["census_ai_v1.py", "emit", "--month", month],
    )
    assert census.main() == 0
    month_dir = tmp_path / "data" / "census" / month
    return (json.loads((month_dir / "pending-manifest.json").read_text()),
            json.loads((month_dir / "census-run.json").read_text()),
            month_dir)


def test_stock_intent_is_derived_and_stamps_the_empty_repo_counter(
        tmp_path, monkeypatch):
    manifest, run, month_dir = _finalize_fixture(
        tmp_path, monkeypatch, "2026-09", members=[{"repo_id": 7}])

    # Earliest (here: only) census month in the archive = the stock enumeration.
    assert manifest["stock_census"] is True
    assert manifest["wave"] == "backlog"
    assert manifest["members"][0]["wave"] == "backlog"
    assert run["stock_census"] is True
    assert run["activation_wave"] == "backlog"
    assert run["aggregate"]["no_default_branch"] == 1
    assert run["pending_manifest_sha256"] == census.sha256(
        month_dir / "pending-manifest.json"
    )
    assert (month_dir / "census-run.sha256").read_text() == (
        census.sha256(month_dir / "census-run.json") + "  census-run.json\n"
    )


def test_a_later_census_is_forward_without_anyone_saying_so(
        tmp_path, monkeypatch):
    stock = tmp_path / "data" / "census" / "2026-08"
    stock.mkdir(parents=True)
    (stock / "pending-manifest.json").write_text(
        json.dumps({"members": [{"repo_id": 1, "wave": "backlog"}]})
    )

    manifest, run, _ = _finalize_fixture(
        tmp_path, monkeypatch, "2026-09", members=[{"repo_id": 7}])
    assert manifest["stock_census"] is False
    assert manifest["wave"] == "forward"
    assert run["activation_wave"] == "forward"


def test_stock_census_flag_is_refused_rather_than_ignored(tmp_path, monkeypatch):
    """Its ABSENCE published the wrong queue, so it may not linger as a no-op."""
    monkeypatch.setattr(census, "REPO", tmp_path)
    monkeypatch.setattr(
        sys, "argv",
        ["census_ai_v1.py", "emit", "--month", "2026-09", "--stock-census"],
    )
    assert census.main() == 2


def test_reemit_never_refiles_a_published_queue_placement(tmp_path):
    """Measured 2026-08-03: a re-emit re-stamped 5,522 backlog members forward.

    Silent at the time and invisible for a month: the inversion only bites in
    September, when real crossings would queue behind a stock backlog wearing
    their label. First stamp wins.
    """
    month_dir = tmp_path / "2026-08"
    month_dir.mkdir(parents=True)
    (month_dir / "pending-manifest.json").write_text(json.dumps({
        "members": [
            {"repo_id": 1, "wave": "backlog"},
            {"repo_id": 2},
        ]}))

    carried = census.previous_wave(month_dir)
    assert carried[1] == "backlog"
    assert 2 not in carried, "an unstamped member takes this census's wave"


def test_finalize_may_not_overwrite_a_wave_it_did_not_publish(
        tmp_path, monkeypatch):
    stock = tmp_path / "data" / "census" / "2026-08"
    stock.mkdir(parents=True)
    (stock / "pending-manifest.json").write_text(json.dumps({"members": []}))

    manifest, _, _ = _finalize_fixture(
        tmp_path, monkeypatch, "2026-09",
        members=[{"repo_id": 7, "wave": "backlog"}])
    # 2026-09 is a forward census, but this member was already filed backlog.
    assert manifest["members"][0]["wave"] == "backlog"


def test_dead_channel_is_retained_only_for_historical_artifacts():
    assert "weak-topic+second" in census.CHANNELS
    table_rows = [
        line for line in census.ACT.read_text().splitlines()
        if line.startswith("|")
    ]
    assert not [line for line in table_rows if "weak-topic+second" in line]


def test_reemit_never_unpublishes_an_activation(tmp_path, monkeypatch):
    """A census may recompute who QUALIFIES; it may never un-publish history.

    Measured 2026-08-03: the first tranche marked ten members `activated`, and a
    re-emit an hour later - run for an unrelated fix - regenerated the manifest
    and wiped those marks. The next weekly tranche would have re-selected the
    same ten heads, applied zero because they are already members, and the
    backlog would never have drained. An adversarial review had already found
    that failure by a different route; regeneration reopened it.
    """
    import census_ai_v1 as census

    month_dir = tmp_path / "2026-08"
    month_dir.mkdir(parents=True)
    (month_dir / "pending-manifest.json").write_text(json.dumps({
        "members": [
            {"repo_id": 1, "status": "activated", "activated_on": "2026-08-03"},
            {"repo_id": 2, "status": "pending"},
        ]}))

    carried = census.previous_activation(month_dir)
    assert carried[1]["status"] == "activated"
    assert carried[1]["activated_on"] == "2026-08-03"
    assert 2 not in carried, "pending is the default, not carried state"


def test_an_overrunning_batch_is_halved_instead_of_resubmitted(monkeypatch):
    """A batch too heavy for the server must not be retried unchanged.

    September 2026: twenty candidates including pytorch, TypeScript and
    three.js returned HTTP 504 with no body, and the retry loop resubmitted
    the same twenty eight times - the phase stalled at 60 of 79102 done.
    Halving answers the same repositories, so a weight failure may never
    present as a stalled census.
    """
    seen = []

    def fake_graphql(query, attempts=8):
        size = query.count("nameWithOwner")
        seen.append(size)
        if size > 2:
            raise RuntimeError("graphql failed after retries")
        return ({f"r{i}": {"nameWithOwner": f"group/r{i}"}
                 for i in range(size)}, True)

    monkeypatch.setattr(census, "gh_graphql", fake_graphql)
    batch = [{"id": i, "full_name": f"group/r{i}"} for i in range(4)]

    data, clean = census.deep_fetch(batch)

    assert clean is True
    assert sorted(data) == ["r0", "r1", "r2", "r3"]
    assert seen[0] == 4 and max(seen[1:]) <= 2   # halved, never resubmitted


def test_a_single_repository_that_never_answers_is_not_silently_dropped(
        monkeypatch):
    """Halving bottoms out at one repo; there, failure must still raise."""
    def always_fails(query, attempts=8):
        raise RuntimeError("graphql failed after retries")

    monkeypatch.setattr(census, "gh_graphql", always_fails)

    with pytest.raises(RuntimeError):
        census.deep_fetch([{"id": 1, "full_name": "group/one"}])


def test_previous_activation_drops_unavailable_and_unseeded(tmp_path):
    """unavailable used to be copied into every later census, and activated
    used to stick after the seed was retired. A caller with no registry still
    receives every activated id; activated_on still follows the later manifest.
    """
    early = tmp_path / "2026-08"
    early.mkdir()
    (early / "pending-manifest.json").write_text(json.dumps({"members": [
        {"repo_id": 1, "status": "activated", "activated_on": "2026-08-03"},
        {"repo_id": 2, "status": "unavailable", "unavailable_on": "2026-08-03"},
        {"repo_id": 3, "status": "activated", "activated_on": "2026-08-04"},
        {"repo_id": 4, "status": "pending"},
    ]}))
    later = tmp_path / "2026-09"
    later.mkdir()
    (later / "pending-manifest.json").write_text(json.dumps({"members": [
        {"repo_id": 1, "status": "activated", "activated_on": "2026-09-01"},
        {"repo_id": 5, "status": "unavailable"},
    ]}))
    month_dir = tmp_path / "2026-10"
    month_dir.mkdir()

    carried = census.previous_activation(month_dir, {1})
    assert set(carried) == {1}
    assert carried[1]["status"] == "activated"
    assert carried[1]["activated_on"] == "2026-09-01"

    kept = census.previous_activation(month_dir)
    assert set(kept) == {1, 3}
    assert kept[3]["activated_on"] == "2026-08-04"


def test_emit_admits_unseeded_and_previously_unavailable_as_pending(
        tmp_path, monkeypatch):
    """Twelve systems the November census admitted stayed out of the registry
    because an old unavailable or activated mark was copied onto the new one.
    """
    monkeypatch.setattr(census, "REPO", tmp_path)
    monkeypatch.setattr(census, "registry_ids", lambda: {})
    # emit records the act's path relative to REPO. The fixture tree is not
    # the checkout, so the act has to live inside it too.
    act = tmp_path / "governance" / "CENSUS-AI-V1-PREDICATE-2026-08-03.md"
    act.parent.mkdir(parents=True)
    act.write_text("predicate\n")
    monkeypatch.setattr(census, "ACT", act)
    prior = tmp_path / "data" / "census" / "2026-10"
    prior.mkdir(parents=True)
    (prior / "pending-manifest.json").write_text(json.dumps({"members": [
        {"repo_id": 10, "status": "activated", "activated_on": "2026-10-01",
         "full_name": "group/live", "wave": "backlog"},
        {"repo_id": 11, "status": "unavailable", "unavailable_on": "2026-10-01",
         "full_name": "group/was-down", "wave": "forward"},
        {"repo_id": 12, "status": "activated", "activated_on": "2026-10-02",
         "full_name": "group/retired", "wave": "forward"},
    ]}))
    seeds_path = tmp_path / "etl" / "seeds.json"
    seeds_path.parent.mkdir()
    seeds_path.write_text(json.dumps({
        "meta": {},
        "verticals": {"existing": {
            "label": "Existing", "industry_slug": "ai", "subniche_slug": "existing",
            "entities": [{
                "github_repo": "group/live", "entity_type": "repo", "repo_id": 10,
                "name": "live", "openalex_work_ids": [],
            }],
        }},
    }))
    month_dir = tmp_path / "data" / "census" / "2026-11"
    month_dir.mkdir()
    description = "Inference server for model workloads"
    rows = [
        _raw_row(10, "live", description),
        _raw_row(11, "was-down", description),
        _raw_row(12, "retired", description),
        _raw_row(13, "fresh", description),
    ]
    deep = [_deep_row(row) for row in rows]
    (month_dir / "raw-500plus-complete.json").write_text(
        json.dumps({"collected": len(rows)})
    )
    (month_dir / "raw-500plus.jsonl").write_text(
        "".join(json.dumps(row) + "\n" for row in rows)
    )
    (month_dir / "deepcheck.jsonl").write_text(
        "".join(json.dumps(row) + "\n" for row in deep)
    )

    census.emit(month_dir)

    members = {
        member["repo_id"]: member
        for member in json.loads((month_dir / "pending-manifest.json").read_text())["members"]
    }
    assert set(members) == {10, 11, 12, 13}
    assert members[10]["status"] == "activated"
    assert members[10]["activated_on"] == "2026-10-01"
    assert members[10]["wave"] == "backlog"
    assert members[11]["status"] == "pending"
    assert "unavailable_on" not in members[11]
    assert members[11]["wave"] == "forward"
    assert members[12]["status"] == "pending"
    assert "activated_on" not in members[12]
    assert members[13]["status"] == "pending"
