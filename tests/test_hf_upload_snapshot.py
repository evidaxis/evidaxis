"""Publication regressions for confirmed personal-to-organization transfers."""
import csv
import json
import re
import pytest

from scripts import hf_upload_snapshot as hf
from scripts.person_free import build_handle_index, handle_hits


@pytest.fixture
def publication_repo(tmp_path, monkeypatch):
    repo = tmp_path / "repo"
    (repo / "etl").mkdir(parents=True)
    handles = repo / "web/src/data/person-free-handles.json"
    handles.parent.mkdir(parents=True)
    handles.write_bytes((hf.REPO / "web/src/data/person-free-handles.json").read_bytes())
    (repo / "etl/owner_types.json").write_text(json.dumps({
        "schema_version": "owner_types_1",
        "repos": {
            "mensfeld/code-on-incus": {
                "owner_type": "Organization", "repo_id": 1129585228, "full_name": "coipond/coi",
            },
            "current-person/tool": {
                "owner_type": "User", "repo_id": 7, "full_name": "current-person/tool",
            },
        },
    }))
    monkeypatch.setattr(hf, "REPO", repo)
    return repo


@pytest.mark.parametrize(("homepage", "expected"), [
    ("https://github.com/mensfeld/code-on-incus", "https://github.com/coipond/coi"),
    ("https://www.GitHub.com/mensfeld/code-on-incus?tab=readme#top", "https://github.com/coipond/coi"),
    ("https://coipond.ai", "https://coipond.ai"),
    ("https://github.com.example.test/project", "https://github.com.example.test/project"),
    (None, None),
])
def test_confirmed_transfer_projects_homepage_without_mutating_archive(publication_repo, tmp_path, homepage, expected):
    original = {"entities": [{
        "entity_id": "e_WJWEQY59YG9", "github_repo": "mensfeld/code-on-incus", "homepage": homepage,
    }]}
    before = json.dumps(original)
    projected = hf.project_person_free(original)
    assert projected["entities"] == [{
        "entity_id": "e_WJWEQY59YG9", "github_repo": "coipond/coi", "homepage": expected,
    }]
    assert json.dumps(original) == before
    assert "mensfeld" not in json.dumps(projected)
    stage = tmp_path / "upload"
    stage.mkdir()
    (stage / "snapshot.json").write_text(json.dumps(projected))
    hf._assert_person_free(stage)


@pytest.mark.parametrize("leak", [
    "mensfeld", "MENSFELD", "@mensfeld", "https://github.com/mensfeld/code-on-incus",
])
@pytest.mark.parametrize("retained_in_cache", [True, False])
def test_former_personal_owner_stays_banned(publication_repo, tmp_path, leak, retained_in_cache):
    if not retained_in_cache:
        cache_path = publication_repo / "etl/owner_types.json"
        cache = json.loads(cache_path.read_text())
        cache["repos"].pop("mensfeld/code-on-incus")
        cache_path.write_text(json.dumps(cache))
    stage = tmp_path / "upload"
    stage.mkdir()
    (stage / "snapshot.json").write_text(json.dumps({"homepage": leak}))
    with pytest.raises(SystemExit, match=r"rule=f hash=[0-9a-f]{8}"):
        hf._assert_person_free(stage)


def test_user_owned_projection_and_guard_remain_active(publication_repo, tmp_path):
    projected = hf.project_person_free({"entities": [{
        "github_repo": "current-person/tool", "homepage": "https://github.com/current-person/tool",
    }]})
    assert projected == {"entities": [{
        "repository": {"repo_name": "tool", "owner_type": "user", "repo_ref": "gh:7"},
    }]}
    stage = tmp_path / "upload"
    stage.mkdir()
    (stage / "snapshot.json").write_text(json.dumps(projected))
    hf._assert_person_free(stage)
    (stage / "snapshot.json").write_text("current-person")
    with pytest.raises(SystemExit, match=r"rule=f hash=[0-9a-f]{8}"):
        hf._assert_person_free(stage)


# Parity with web/src/lib/personFree.test.ts. Handles here are synthetic.
_SCALE = build_handle_index(["f", "av", "78", "100", "e", "synth-owner", "longhandle", "q00"])


def test_short_or_numeric_handles_ignore_ordinary_text():
    ordinary = "A free weekly archive of 100 systems, 78 of them with a figure; av. commits"
    paths = '<a href="/e/e_ZZZKJHG7Q9A/">agentmemory</a> /ai/cohorts/x/page/100/'
    assert handle_hits(ordinary, _SCALE) == []
    assert handle_hits(paths, _SCALE) == []
    assert handle_hits("code q00", _SCALE) == []


def test_handle_in_repository_slug_and_github_url():
    assert handle_hits("synth-owner/widget", _SCALE) == ["synth-owner"]
    assert handle_hits("https://github.com/synth-owner/widget", _SCALE) == ["synth-owner"]
    assert handle_hits("https://api.github.com/repos/synth-owner/widget", _SCALE) == ["synth-owner"]
    assert handle_hits("see https://github.com/f/repo and https://github.com/100/x", _SCALE) == ["f", "100"]
    assert handle_hits("https://github.com/q00/x", _SCALE) == ["q00"]


def test_mention_and_standalone_distinctive_handle():
    assert handle_hits("thanks @AV", _SCALE) == ["av"]
    assert handle_hits("Built by Synth-Owner.", _SCALE) == ["synth-owner"]
    assert handle_hits("LONGHANDLE model", _SCALE) == ["longhandle"]


def test_distinctive_handle_requires_whole_hyphenated_word():
    assert handle_hits("longhandling and synth-ownerfan and xsynth-owner and synth-owner2", _SCALE) == []
    assert handle_hits("widget-synth-owner-fan", _SCALE) == []


def _tiny_repo(tmp_path, repos):
    repo = tmp_path / "repo"
    (repo / "etl").mkdir(parents=True)
    data = repo / "web/src/data"
    data.mkdir(parents=True)
    (data / "person-free-handles.json").write_text("[]")
    (repo / "etl/owner_types.json").write_text(json.dumps({
        "schema_version": "owner_types_1",
        "repos": repos,
    }))
    return repo


def test_guard_ignores_ordinary_text_and_catches_a_real_handle(tmp_path, monkeypatch):
    repo = _tiny_repo(tmp_path, {
        "f/widget": {"owner_type": "User", "repo_id": 1, "full_name": "f/widget"},
        "av/widget": {"owner_type": "User", "repo_id": 2, "full_name": "av/widget"},
        "78/widget": {"owner_type": "User", "repo_id": 3, "full_name": "78/widget"},
        "100/widget": {"owner_type": "User", "repo_id": 4, "full_name": "100/widget"},
        "synth-owner/widget": {"owner_type": "User", "repo_id": 5, "full_name": "synth-owner/widget"},
    })
    monkeypatch.setattr(hf, "REPO", repo)
    stage = tmp_path / "upload"
    stage.mkdir()
    blob = stage / "snapshot.json"
    blob.write_text("A free weekly archive of 100 systems, 78 of them with a figure; av. commits")
    hf._assert_person_free(stage)
    blob.write_text("synth-owner/widget")
    with pytest.raises(SystemExit, match=r"rule=f hash=[0-9a-f]{8}") as caught:
        hf._assert_person_free(stage)
    assert caught.value.code == 3
    blob.write_text("thanks @synth-owner")
    with pytest.raises(SystemExit, match=r"rule=f hash=[0-9a-f]{8}"):
        hf._assert_person_free(stage)
    blob.write_text("Built by Synth-Owner.")
    with pytest.raises(SystemExit, match=r"rule=f hash=[0-9a-f]{8}"):
        hf._assert_person_free(stage)


def test_projection_neutralizes_handle_name_and_package_label(tmp_path, monkeypatch):
    repo = _tiny_repo(tmp_path, {
        "synth-owner/synth-owner": {
            "owner_type": "User", "repo_id": 11, "full_name": "synth-owner/synth-owner",
        },
        "example-org/widget": {
            "owner_type": "Organization", "repo_id": 12, "full_name": "example-org/widget",
        },
    })
    monkeypatch.setattr(hf, "REPO", repo)
    original = {"entities": [
        {
            "entity_id": "e_SYNTH0001",
            "name": "Synth-Owner",
            "slug": "synth-owner",
            "github_repo": "synth-owner/synth-owner",
            "homepage": "https://github.com/synth-owner/synth-owner",
            "note": "maintained as synth-owner",
            "deps": {"system": "pypi", "package": "synth-owner"},
        },
        {
            "entity_id": "e_ORG0000001",
            "name": "Widget",
            "slug": "widget",
            "github_repo": "example-org/widget",
            "homepage": "https://example.org",
            "deps": {"system": "pypi", "package": "torch"},
        },
    ]}
    before = json.dumps(original)
    projected = hf.project_person_free(original)
    assert json.dumps(original) == before
    masked = projected["entities"][0]
    assert masked["name"] == "System e_SYNTH0001"
    assert masked["slug"] == "e_synth0001"
    assert masked["deps"]["package"] == "package not shown"
    assert "note" not in masked
    assert "github_repo" not in masked
    assert masked["repository"]["repo_name"] is None
    assert "synth-owner" not in json.dumps(projected).lower()
    kept = projected["entities"][1]
    assert kept["name"] == "Widget"
    assert kept["github_repo"] == "example-org/widget"
    assert kept["homepage"] == "https://example.org"
    assert kept["deps"]["package"] == "torch"
    stage = tmp_path / "upload"
    stage.mkdir()
    (stage / "snapshot.json").write_text(json.dumps(projected))
    hf._assert_person_free(stage)


@pytest.mark.parametrize("date", ["2026-10-03", "2026-09-26", "2026-09-19"])
def test_dry_run_real_snapshot_has_zero_guard_hits(date, capsys):
    assert hf.main(["--date", date, "--dry-run"]) == 0
    out = capsys.readouterr().out
    assert f"dry-run {date}:" in out
    assert "guard_hits=0" in out


# ---------------------------------------------------------------- review fixes 2026-10-04
from scripts import person_free as pf


def _idx(*handles):
    return pf.build_handle_index(handles)


@pytest.mark.parametrize("text", [
    "https://github.com/q7", "see github.com/q7?tab=repositories", "https://q7.github.io/site",
    "https://raw.githubusercontent.com/q7/tool/main/a.png", "github.com%2Fsynthuser%2Frepo",
])
def test_github_contexts_and_encoding_catch_handles(text):
    index = _idx("q7", "synthuser")
    hits = set(pf.handle_hits(text, index)) | set(pf.handle_hits(pf.lenient_decoded(text), index))
    assert hits & {"q7", "synthuser"}


@pytest.mark.parametrize("text", ["growth of 78% in q7 terms", "f is a letter", "github.com/some-org-name"])
def test_ordinary_text_still_clean(text):
    assert pf.handle_hits(text, _idx("78", "f")) == []


@pytest.mark.parametrize("value", ["f", "78", " F "])
def test_whole_value_equal_to_short_handle_reveals_it(value):
    assert pf.reveals_handle(value, _idx("f", "78"))


def test_homepage_checked_against_stored_and_canonical_owner():
    assert pf.safe_user_homepage("https://jd.dev", ("jd-new", "jd")) is None
    assert pf.safe_user_homepage("https://example.org", ("jd-new", "jd")) == "https://example.org"


def test_unclassified_repo_exits_4_not_a_warning(publication_repo, tmp_path, monkeypatch):
    snap_dir = tmp_path / "snaps" / "2026-10-03"
    snap_dir.mkdir(parents=True)
    (snap_dir / "snapshot.json").write_text(json.dumps({"snapshot_date": "2026-10-03", "entities": [
        {"entity_id": "e_SYNTH0000001", "name": "tool", "github_repo": "unknown-owner/tool"}]}))
    monkeypatch.setattr(hf, "SNAPSHOTS", tmp_path / "snaps")
    assert hf.main(["--date", "2026-10-03", "--dry-run"]) == 4


def test_public_hf_receipt_reads_both_projected_files(tmp_path, monkeypatch):
    import io

    stage = tmp_path / "2026-10-24"
    stage.mkdir()
    for name in ("snapshot.json", "entities.csv"):
        (stage / name).write_bytes(b"projected bytes")
    urls = []

    def fetch(request, timeout):
        urls.append(request.full_url)
        return io.BytesIO(b"projected bytes")

    monkeypatch.setattr(hf, "urlopen", fetch)
    hf.verify_public_upload(stage)
    assert urls == [f"https://huggingface.co/datasets/{hf.DATASET}/resolve/main/2026-10-24/{name}"
                    for name in ("snapshot.json", "entities.csv")]
    monkeypatch.setattr(hf, "urlopen", lambda *args, **kwargs: io.BytesIO(b"old bytes"))
    with pytest.raises(ValueError, match="content differs"):
        hf.verify_public_upload(stage)


@pytest.mark.parametrize("date", ["2026-10-17", "2026-10-24"])
def test_staged_card_selects_uploaded_csv(publication_repo, tmp_path, monkeypatch, date):
    import yaml

    folder = tmp_path / "snapshots" / date
    folder.mkdir(parents=True)
    (folder / "snapshot.json").write_text(json.dumps({"snapshot_date": date, "entities": [
        {"entity_id": "e_FIXTURE", "name": "Fixture"}]}))
    monkeypatch.setattr(hf, "SNAPSHOTS", folder.parent)
    template = hf.CARD.read_bytes()

    def check_stage(stage):
        card = (stage / "README.md").read_text()
        metadata = yaml.safe_load(card.split("---", 2)[1])
        config, = metadata["configs"]
        assert config["config_name"] == "default" and config["default"] is True
        files, = config["data_files"]
        assert files == {"split": "train", "path": f"{date}/entities.csv"}
        assert (stage / files["path"]).is_file()
        return []

    monkeypatch.setattr(hf, "_person_free_hits", check_stage)
    assert hf.main(["--date", date, "--dry-run"]) == 0
    assert hf.CARD.read_bytes() == template


def test_hf_upload_and_receipt_failures_stay_nonzero(publication_repo, tmp_path, monkeypatch):
    from types import SimpleNamespace

    folder = tmp_path / "snapshots/2026-10-24"
    folder.mkdir(parents=True)
    (folder / "snapshot.json").write_text('{"snapshot_date":"2026-10-24","entities":[{"entity_id":"e_FIXTURE","name":"Fixture"}]}')
    monkeypatch.setattr(hf, "SNAPSHOTS", folder.parent)
    monkeypatch.setattr(hf, "_load_token", lambda: "test-token")
    monkeypatch.setattr(hf.shutil, "which", lambda name: "/bin/hf")
    monkeypatch.setattr(hf, "_person_free_hits", lambda path: [])
    monkeypatch.setattr(hf.subprocess, "run", lambda *args, **kwargs: SimpleNamespace(returncode=1))
    assert hf.main(["--date", "2026-10-24"]) == 5
    monkeypatch.setattr(hf.subprocess, "run", lambda *args, **kwargs: SimpleNamespace(returncode=0))

    def unavailable(stage):
        raise OSError("unavailable")

    monkeypatch.setattr(hf, "verify_public_upload", unavailable)
    assert hf.main(["--date", "2026-10-24"]) == 5
    monkeypatch.setattr(hf, "verify_public_upload", lambda stage: None)
    assert hf.main(["--date", "2026-10-24"]) == 0


@pytest.mark.parametrize("failure", ["configuration", "data", "card", "receipt", "none", "dry-run"])
def test_publication_marker_distinguishes_pre_upload_and_readback_failures(publication_repo, tmp_path, monkeypatch, failure):
    from types import SimpleNamespace

    date = "2026-10-24"
    folder = tmp_path / "snapshots" / date
    folder.mkdir(parents=True)
    (folder / "snapshot.json").write_text(json.dumps({"snapshot_date": date, "entities": [
        {"entity_id": "e_FIXTURE", "name": "Fixture"}]}))
    output = tmp_path / "step-output"
    monkeypatch.setenv("GITHUB_OUTPUT", str(output))
    monkeypatch.setattr(hf, "SNAPSHOTS", folder.parent)
    monkeypatch.setattr(hf, "_load_token", lambda: "" if failure == "configuration" else "test-token")
    monkeypatch.setattr(hf.shutil, "which", lambda name: "/bin/hf")
    monkeypatch.setattr(hf, "_person_free_hits", lambda path: [])
    calls = []

    def upload(command, **kwargs):
        calls.append(command)
        if len(calls) == 1:
            assert not output.exists(), "no publication before the dated upload succeeds"
        else:
            assert output.is_file(), "publication marker must precede card upload"
            assert output.read_text() == "published=true\n", "publication precedes card and receipt"
        failed = (failure == "data" and len(calls) == 1) or (failure == "card" and len(calls) == 2)
        return SimpleNamespace(returncode=1 if failed else 0)

    def receipt(stage):
        assert output.is_file(), "publication marker must precede readback"
        assert output.read_text() == "published=true\n"
        if failure == "receipt":
            raise ValueError("HF public content differs")

    monkeypatch.setattr(hf.subprocess, "run", upload)
    monkeypatch.setattr(hf, "verify_public_upload", receipt)
    code = hf.main(["--date", date] + (["--dry-run"] if failure == "dry-run" else []))
    assert code == (0 if failure in {"none", "dry-run"} else 4 if failure == "configuration" else 5)
    if failure in {"card", "receipt", "none"}:
        assert output.is_file()
        assert output.read_text() == "published=true\n"
    else:
        assert not output.exists()


# Saturday release (review 2026-12-16, P1 1): the staged HF publication must not
# carry a personal login inside a compound system name in any field. Synthetic
# owners: one distinctive, one short and one numeric login.
_COMPOUND_LOGINS = ("zz-drill-owner", "zq", "4242")


def _compound_publication(tmp_path, monkeypatch, owner_type="User", masks=None):
    repo = _tiny_repo(tmp_path, {
        "zz-drill-owner/widget-zz-drill-owner": {
            "owner_type": owner_type, "repo_id": 41, "full_name": "zz-drill-owner/widget-zz-drill-owner"},
        "zq/zq-lab": {"owner_type": "User", "repo_id": 42, "full_name": "zq/zq-lab"},
        "4242/tool-4242": {"owner_type": "User", "repo_id": 43, "full_name": "4242/tool-4242"},
        "example-org/widget": {"owner_type": "Organization", "repo_id": 44, "full_name": "example-org/widget"},
    })
    if masks is not None:
        (repo / "web/src/data/archive-name-masks.json").write_text(json.dumps(masks))
    date = "2026-12-19"
    snapshots = repo / "data/snapshots"
    (snapshots / date).mkdir(parents=True)
    axes = lambda text: {"github_commit_velocity": {"cohort_z": 0.4},
                         "openalex_citation_momentum": {"cohort_z": None, "proxy": f"{text} preprint proxy"}}
    entity = lambda entity_id, name, repo_path, **extra: {
        "entity_id": entity_id, "name": name, "slug": name.lower(), "github_repo": repo_path,
        "cohort": "fixture-cohort", "status": "measured", "momentum": 0.5, "axes": axes(name),
        "note": f"{name}: maintained weekly", **extra}
    (snapshots / date / "snapshot.json").write_text(json.dumps({
        "snapshot_id": "fixture-w51", "snapshot_date": date, "methodology_version": "m3",
        "entities": [
            entity("e_DRILLOWNER1", "Widget-ZZ-Drill-Owner", "zz-drill-owner/widget-zz-drill-owner",
                   homepage="https://widget-zz-drill-owner.example.test", description="Widget ZZ-Drill-Owner docs"),
            entity("e_DRILLSHORT1", "zq-lab", "zq/zq-lab"),
            entity("e_DRILLDIGIT1", "Tool-4242", "4242/tool-4242", homepage="https://tool.example.test"),
            entity("e_DRILLORGAN1", "Widget", "example-org/widget", homepage="https://example.org"),
        ],
    }))
    monkeypatch.setattr(hf, "REPO", repo)
    monkeypatch.setattr(hf, "SNAPSHOTS", snapshots)
    stage = tmp_path / "stage"
    assert hf.main(["--date", date, "--dry-run", "--stage-dir", str(stage)]) == 0
    return stage, date


def _published_strings(stage):
    for path in sorted(p for p in stage.rglob("*") if p.is_file()):
        raw = path.read_text(encoding="utf-8")
        yield path.name, path.name
        if path.suffix == ".json":
            stack = [json.loads(raw)]
            while stack:
                node = stack.pop()
                if isinstance(node, dict):
                    stack += list(node.keys()) + list(node.values())
                elif isinstance(node, list):
                    stack += node
                elif isinstance(node, str):
                    yield path.name, node
        elif path.suffix == ".csv":
            for row in csv.reader(raw.splitlines()):
                for cell in row:
                    yield path.name, cell
        else:
            yield path.name, raw


def _components(text):
    # Independent of the code under test: every run of hyphen-joined components.
    runs = set()
    for word in re.findall(r"[a-z0-9]+(?:-+[a-z0-9]+)*", text.lower()):
        parts = re.split(r"-+", word)
        runs.update("-".join(parts[i:j]) for i in range(len(parts)) for j in range(i + 1, len(parts) + 1))
    return runs


def test_weekly_hf_publication_has_no_login_inside_a_compound_name(tmp_path, monkeypatch):
    stage, date = _compound_publication(tmp_path, monkeypatch)
    assert sorted(p.name for p in stage.rglob("*") if p.is_file()) == ["README.md", "entities.csv", "snapshot.json"]
    leaks = [(name, n) for name, value in _published_strings(stage)
             for n, login in enumerate(_COMPOUND_LOGINS) if login in _components(value)]
    # Report the file and the fixture owner's position, never a login.
    assert leaks == []
    assert "zz-drill-owner" not in "".join(p.read_text().lower() for p in stage.rglob("*") if p.is_file())
    snapshot = json.loads((stage / date / "snapshot.json").read_text())
    by_id = {e["entity_id"]: e for e in snapshot["entities"]}
    for entity_id in ("e_DRILLOWNER1", "e_DRILLSHORT1", "e_DRILLDIGIT1"):
        assert by_id[entity_id]["name"] == f"System {entity_id}"
        assert by_id[entity_id]["slug"] == entity_id.lower()
        assert by_id[entity_id]["repository"]["repo_name"] is None
        assert "note" not in by_id[entity_id]
        assert by_id[entity_id]["axes"]["openalex_citation_momentum"]["proxy"] is None
    assert by_id["e_DRILLOWNER1"]["description"] is None
    assert "homepage" not in by_id["e_DRILLOWNER1"]
    assert by_id["e_DRILLDIGIT1"]["homepage"] == "https://tool.example.test"
    # Organization records and ordinary prose are unchanged.
    assert by_id["e_DRILLORGAN1"]["name"] == "Widget"
    assert by_id["e_DRILLORGAN1"]["note"] == "Widget: maintained weekly"
    assert by_id["e_DRILLORGAN1"]["github_repo"] == "example-org/widget"
    rows = {row["entity_id"]: row for row in csv.DictReader((stage / date / "entities.csv").read_text().splitlines())}
    assert rows["e_DRILLSHORT1"]["name"] == "System e_DRILLSHORT1"
    assert rows["e_DRILLORGAN1"]["name"] == "Widget"


def test_hf_publication_keeps_a_recorded_archive_correction_after_transfer(tmp_path, monkeypatch):
    # The owner became an organization after the site masked this release.
    stage, date = _compound_publication(tmp_path, monkeypatch, owner_type="Organization",
                                        masks={"fixture-w51": ["e_DRILLOWNER1"]})
    snapshot = json.loads((stage / date / "snapshot.json").read_text())
    entity = next(e for e in snapshot["entities"] if e["entity_id"] == "e_DRILLOWNER1")
    assert entity["name"] == "System e_DRILLOWNER1"
    assert entity["slug"] == "e_drillowner1"
    assert "note" not in entity
    assert "Widget-ZZ-Drill-Owner" not in (stage / date / "entities.csv").read_text()


def test_hf_guard_rejects_a_compound_name_in_published_csv_and_json(tmp_path, monkeypatch):
    stage, date = _compound_publication(tmp_path, monkeypatch)
    folder = stage / date
    snapshot = json.loads((folder / "snapshot.json").read_text())
    pristine = (folder / "entities.csv").read_text()
    # A projection regression restores one short-owner name in the CSV only.
    (folder / "entities.csv").write_text(pristine.replace("System e_DRILLSHORT1", "zq-lab"))
    findings = hf._person_free_hits(stage)
    assert len(findings) == 1 and re.fullmatch(r"2026-12-19/entities.csv: rule=i hash=[0-9a-f]{8}", findings[0])
    (folder / "entities.csv").write_text(pristine)
    for entity in snapshot["entities"]:
        if entity["entity_id"] == "e_DRILLOWNER1":
            entity["repository"]["repo_name"] = "widget-zz-drill-owner"
    (folder / "snapshot.json").write_text(json.dumps(snapshot))
    findings = hf._person_free_hits(stage)
    assert findings and all(re.fullmatch(r"2026-12-19/snapshot.json: rule=i hash=[0-9a-f]{8}", line) for line in findings)
    assert not any("zz-drill-owner" in line for line in findings)
