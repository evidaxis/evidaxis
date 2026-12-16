"""Shared fictional vectors, plus publication behavior independent of the classifier."""
import json
import re
import subprocess
import sys
from pathlib import Path

import pytest
from scripts import person_free as pf
from scripts import hf_upload_snapshot as hf

ROOT = Path(__file__).resolve().parents[1]
VECTORS = json.loads((ROOT / "tests/fixtures/person-free-conformance.json").read_text())["cases"]


def write_registry(root, case):
    (root / "etl").mkdir()
    (root / "web/src/data").mkdir(parents=True)
    (root / "etl/owner_types.json").write_text(json.dumps({"repos": case["registry"]}))
    (root / "etl/project_accounts.json").write_text(json.dumps({"accounts": case.get("accounts", {})}))
    (root / "web/src/data/person-free-handles.json").write_text(json.dumps(case.get("floor", [])))


def summary(classified):
    return {"handles": sorted(classified.handles), "stalePaths": sorted(classified.stale_paths),
            "publicRepos": sorted(classified.public_repos)}


@pytest.mark.parametrize("case", VECTORS, ids=lambda case: case["id"])
def test_conformance(case):
    original = json.dumps(case)
    c = pf.classify_registry(case["registry"], case.get("accounts", {}), case.get("floor", []))
    assert summary(c) == case["expected"]
    index = pf.build_handle_index(c.handles, case.get("templateWords", []))
    for probe in case.get("probes", []):
        assert sorted(set(pf.handle_hits(pf.lenient_decoded(probe["text"]), index))) == probe["hits"]
    for probe in case.get("dependencyProbes", []):
        assert pf.dependency_handle_hits(probe["text"], index) == probe["hits"]
    for probe in case.get("packages", []):
        expected = "package not shown" if probe["masked"] or probe.get("systemMasked") else f'{probe["system"]}/{probe["package"]}'
        assert pf.public_package_label(probe["system"], probe["package"], index) == expected
    if p := case.get("projection"):
        assert pf.safe_homepage(p["homepage"], p["repo"], case["registry"][p["repo"]], c, index) == p["expectedHomepage"]
    for probe in case.get("identityProbes", []):
        assert pf.reveals_identity(probe["text"], probe["repo"], case["registry"], index, c) == probe["revealed"], probe["text"]
    if "registryIdentities" in case:
        assert pf.registry_identities(case["registry"], index, c) == case["registryIdentities"]
    for probe in case.get("identityText", []):
        name = probe["repo"].split("/")[1]
        entity = {"entity_id": "e_DRILL", "name": name, "slug": name, "github_repo": probe["repo"]}
        identities = pf.private_identities(entity, case["registry"], index, c)
        assert bool(pf.identity_hits(probe["text"], identities)) == probe["redacted"], probe["text"]
    for probe in case.get("canonicalPaths", []):
        assert pf.publishes_canonical_path(probe["repo"], case["registry"], index, c) == probe["public"], probe["repo"]
    for probe in case.get("ownPackages", []):
        assert pf.reveals_package(probe["system"], probe["package"], index, c,
                                  probe["repo"], case["registry"]) == probe["hidden"], probe["package"]
    assert json.dumps(case) == original


@pytest.mark.parametrize("case,probe", [(c, p) for c in VECTORS for p in c.get("canonicalPaths", [])],
                         ids=lambda value: value.get("repo", value.get("id")))
def test_hf_publishes_canonical_path_only_without_personal_owner(case, probe, tmp_path, monkeypatch):
    """Second review pass, P1 a: the HF mirror follows publicEntity."""
    write_registry(tmp_path, case)
    monkeypatch.setattr(hf, "REPO", tmp_path)
    entry = case["registry"][probe["repo"]]
    entity = {"entity_id": "e_DRILL", "name": "Neutral label", "slug": "neutral-label",
              "github_repo": probe["repo"], "homepage": f"https://github.com/{probe['repo']}"}
    projected = hf.project_person_free({"entities": [entity]})["entities"][0]
    stage = tmp_path / "stage"
    stage.mkdir()
    if probe["public"]:
        assert projected["github_repo"] == entry["full_name"]
    else:
        assert "github_repo" not in projected and "homepage" not in projected
        assert projected["repository"]["repo_name"] is None
        assert entry["full_name"].split("/")[1] not in json.dumps(projected)
        (stage / "snapshot.json").write_text(json.dumps({"entities": [projected]}))
        assert hf._person_free_hits(stage) == []
        # The guard reads github_repo too: a restored canonical path is rejected.
        (stage / "snapshot.json").write_text(json.dumps({"entities": [{**projected, "github_repo": entry["full_name"]}]}))
        findings = hf._person_free_hits(stage)
        assert findings and all(re.fullmatch(r"snapshot.json: rule=[fdi] hash=[0-9a-f]{8}", line) for line in findings)


@pytest.mark.parametrize("case,probe", [(c, p) for c in VECTORS for p in c.get("ownPackages", [])],
                         ids=lambda value: value.get("package", value.get("id")))
def test_hf_hides_a_package_named_after_its_own_personal_owner(case, probe, tmp_path, monkeypatch):
    """Second review pass, P1 c: short and numeric owners included."""
    write_registry(tmp_path, case)
    monkeypatch.setattr(hf, "REPO", tmp_path)
    package = probe["package"]
    entity = {"entity_id": "e_DRILL", "github_repo": probe["repo"],
              "deps": {"system": probe["system"], "package": package, "nested": [package]}}
    projected = hf.project_person_free({"entities": [entity]})["entities"][0]
    expected = "package not shown" if probe["hidden"] else package
    assert projected["deps"] == {"system": probe["system"], "package": expected, "nested": [expected]}


@pytest.mark.parametrize("case,probe", [(c, p) for c in VECTORS for p in c.get("identityProbes", [])],
                         ids=lambda value: value.get("text", value.get("id")))
def test_hf_projects_own_compound_identity(case, probe, tmp_path, monkeypatch):
    """The HF mirror follows the site: name, slug, repository name and repeats."""
    write_registry(tmp_path, case)
    monkeypatch.setattr(hf, "REPO", tmp_path)
    text = probe["text"]
    entity = {"entity_id": "e_DRILL", "name": text, "slug": text.lower(), "github_repo": probe["repo"],
              "note": f"{text} keeps a note", "axes": {"openalex_citation_momentum": {"proxy": f"{text} proxy"}}}
    projected = hf.project_person_free({"entities": [entity]})["entities"][0]
    assert projected["name"] == ("System e_DRILL" if probe["revealed"] else text)
    assert projected["slug"] == ("e_drill" if probe["revealed"] else text.lower())
    assert ("note" in projected) == (not probe["revealed"])
    assert projected["axes"]["openalex_citation_momentum"]["proxy"] == (None if probe["revealed"] else f"{text} proxy")
    stage = tmp_path / "stage"
    stage.mkdir()
    (stage / "snapshot.json").write_text(json.dumps({"entities": [projected]}))
    assert hf._person_free_hits(stage) == []
    # The guard reads the published bytes, not the projection's own verdict:
    # restore the original name in an otherwise projected record.
    restored = {**projected, "name": text, "slug": text.lower()}
    (stage / "snapshot.json").write_text(json.dumps({"entities": [restored]}))
    findings = hf._person_free_hits(stage)
    assert bool(findings) == probe["revealed"]
    assert all(re.fullmatch(r"snapshot.json: rule=[fdi] hash=[0-9a-f]{8}", line) for line in findings)


@pytest.mark.parametrize("case,probe", [(c, p) for c in VECTORS for p in c.get("packages", [])],
                         ids=lambda value: value.get("id", value.get("package")))
def test_hf_dependency_token_projection(case, probe, tmp_path, monkeypatch):
    write_registry(tmp_path, case)
    monkeypatch.setattr(hf, "REPO", tmp_path)
    package = probe["package"]
    original = {"entities": [{"entity_id": "e_DRILL", "github_repo": "zz-drill-former/tool",
        "deps": {"system": probe["system"], "package": package,
                 "source": package, "nested": [{"alias": package}, package], "count": 7},
        "description": package, "signals": [{"package": package}]}]}
    before = json.dumps(original)
    projected = hf.project_person_free(original)
    expected = "package not shown" if probe["masked"] else package
    assert projected["entities"][0]["deps"] == {
        "system": "package not shown" if probe.get("systemMasked") else probe["system"],
        "package": expected, "source": expected,
        "nested": [{"alias": expected}, expected], "count": 7}
    assert projected["entities"][0]["signals"] == [{"package": "package not shown" if probe.get("textMasked") else package}]
    assert projected["entities"][0]["description"] == (None if probe.get("textMasked") else package)
    assert json.dumps(original) == before
    stage = tmp_path / "stage"
    stage.mkdir()
    path = stage / "snapshot.json"
    path.write_text(json.dumps(projected))
    assert hf._person_free_hits(stage) == []
    for document, masked in [
        ({"deps": {"system": probe["system"]}}, probe.get("systemMasked", False)),
        ({"deps": {"package": package}}, probe["masked"]),
        ({"wrapper": [{"deps": {"nested": [{"alias": package}, package]}}]}, probe["masked"]),
        ({"description": package, "signals": [{"package": package}]}, probe.get("textMasked", False)),
    ]:
        path.write_text(json.dumps(document))
        findings = hf._person_free_hits(stage)
        assert bool(findings) == masked
        assert all(re.fullmatch(r"snapshot.json: rule=[fg] hash=[0-9a-f]{8}", line) for line in findings)


@pytest.mark.parametrize("case", [c for c in VECTORS if "publicPaths" in c], ids=lambda c: c["id"])
def test_hyphenated_public_paths_remain_public(case, tmp_path, monkeypatch):
    write_registry(tmp_path, case)
    monkeypatch.setattr(hf, "REPO", tmp_path)
    stage = tmp_path / "stage"
    for repo in case["publicPaths"]:
        entity = {"entity_id": "e_DRILL", "name": repo.split('/')[1], "slug": repo.split('/')[1],
                  "github_repo": repo, "homepage": f"https://github.com/{repo}", "description": repo}
        projected = hf.project_person_free({"entities": [entity]})
        assert projected["entities"] == [entity]
        path = stage / repo / 'page.json'
        path.parent.mkdir(parents=True)
        path.write_text(json.dumps(projected))
    assert hf._person_free_hits(stage) == []


def test_hf_dependency_guard_scans_raw_encoded_tokens(tmp_path, monkeypatch):
    case = next(c for c in VECTORS if c["id"] == "dependency-package-token-boundaries")
    write_registry(tmp_path, case)
    monkeypatch.setattr(hf, "REPO", tmp_path)
    stage = tmp_path / "stage"
    stage.mkdir()
    (stage / "snapshot.json").write_text(json.dumps({"deps": {"package": "widget-zz-drill-person%61"}}))
    findings = hf._person_free_hits(stage)
    assert len(findings) == 1
    assert re.fullmatch(r"snapshot.json: rule=g hash=[0-9a-f]{8}", findings[0])


@pytest.mark.parametrize("case", VECTORS, ids=lambda case: case["id"])
def test_loaded_classification(case, tmp_path):
    write_registry(tmp_path, case)
    assert summary(pf.load_classification(tmp_path)) == case["expected"]
    index, stale = pf.load_handle_index(tmp_path)
    assert sorted(index.all) == case["expected"]["handles"]
    assert list(stale) == case["expected"]["stalePaths"]
    if "strictExpected" in case:
        assert summary(pf.load_classification(tmp_path, project_accounts=False)) == case["strictExpected"]
        strict_index, strict_stale = pf.load_handle_index(tmp_path, project_accounts=False)
        assert sorted(strict_index.all) == case["strictExpected"]["handles"]
        assert list(strict_stale) == case["strictExpected"]["stalePaths"]


@pytest.mark.parametrize("case", [c for c in VECTORS if "projection" in c], ids=lambda c: c["id"])
def test_hf_projection_experiments(case, tmp_path, monkeypatch):
    write_registry(tmp_path, case)
    monkeypatch.setattr(hf, "REPO", tmp_path)
    p = case["projection"]
    result = hf.project_person_free({"entities": [{"entity_id": "e_DRILL", "github_repo": p["repo"], "homepage": p["homepage"]}]})
    assert result["entities"][0].get("homepage") == p["expectedHomepage"]
    stage = tmp_path / "stage"
    stage.mkdir()
    (stage / "snapshot.json").write_text(json.dumps(result))
    assert hf._person_free_hits(stage) == []


@pytest.mark.parametrize("case", [c for c in VECTORS if "diagnostics" in c], ids=lambda c: c["id"])
def test_diagnostic_path_uses_full_classification(case, tmp_path, monkeypatch):
    write_registry(tmp_path, case)
    monkeypatch.setattr(hf, "REPO", tmp_path)
    for n, probe in enumerate(case["diagnostics"]):
        stage = tmp_path / f"stage-{n}"
        leak = stage / probe["path"]
        leak.parent.mkdir(parents=True)
        leak.write_text(json.dumps({"text": f'@{probe["value"]}'}))
        findings = hf._person_free_hits(stage)
        assert findings
        for line in findings:
            if probe["privatePath"]:
                assert re.fullmatch(r"\[path:[0-9a-f]{8}\]: rule=[fd] hash=[0-9a-f]{8}", line)
            else:
                assert line.startswith(probe["path"] + ":")
        assert any(f'rule={probe["rule"]} ' in line for line in findings)


@pytest.mark.parametrize("case", [c for c in VECTORS if "decimalEntities" in c], ids=lambda c: c["id"])
def test_hf_scans_out_of_range_html_entities(case, tmp_path, monkeypatch):
    write_registry(tmp_path, case)
    monkeypatch.setattr(hf, "REPO", tmp_path)
    stage = tmp_path / "stage"
    stage.mkdir()
    for probe in case["decimalEntities"]:
        assert pf.decimal_entities_decoded(probe["text"]) == probe["decoded"]
        (stage / "page.json").write_text(probe["text"])
        findings = hf._person_free_hits(stage)
        assert len(findings) == len(probe["hits"])
        assert all(re.fullmatch(r"page.json: rule=f hash=[0-9a-f]{8}", line) for line in findings)


def test_diagnostic_is_salted_and_does_not_print_identifiers():
    index = pf.build_handle_index(["zz-drill-secret"])
    line = pf.diagnostic("zz-drill-secret/page.json", "f", "zz-drill-secret", index)
    assert "zz-drill-secret" not in line
    assert re.fullmatch(r"\[path:[0-9a-f]{8}\]: rule=f hash=[0-9a-f]{8}", line)
    assert line == pf.diagnostic("zz-drill-secret/page.json", "f", "zz-drill-secret", index)
    script = "from scripts.person_free import diagnostic; print(diagnostic('page.json', 'f', 'zz-drill-secret'))"
    outputs = [subprocess.check_output([sys.executable, '-c', script], cwd=ROOT) for _ in range(2)]
    assert outputs[0] != outputs[1]
    line = pf.diagnostic("zz-drill-lab/given/page.json", "d", "zz-drill-lab/given", index)
    assert re.fullmatch(r"\[path:[0-9a-f]{8}\]: rule=d hash=[0-9a-f]{8}", line)


def test_exact_short_field_values_are_masked_even_when_present_in_source():
    index = pf.build_handle_index(['f', '78', 'system'], ['f', '78', 'system'])
    assert pf.reveals_handle(' F ', index)
    assert pf.reveals_handle('78', index)
    assert not pf.reveals_handle('System', index)


def test_hf_masks_stale_paths_in_free_text_and_diagnostics(tmp_path, monkeypatch):
    case = VECTORS[0]
    (tmp_path / 'etl').mkdir()
    (tmp_path / 'web/src/data').mkdir(parents=True)
    (tmp_path / 'etl/owner_types.json').write_text(json.dumps({'repos': case['registry']}))
    (tmp_path / 'web/src/data/person-free-handles.json').write_text('[]')
    monkeypatch.setattr(hf, 'REPO', tmp_path)
    path = 'zz-drill-lab/given'
    entity = {'entity_id': 'e_DRILL', 'github_repo': path, 'description': path, 'deps': {'package': path}}
    projected = hf.project_person_free({'entities': [entity]})['entities'][0]
    assert projected['description'] is None
    assert projected['deps']['package'] == 'package not shown'
    stage = tmp_path / 'stage'
    leak = stage / path / 'page.json'
    leak.parent.mkdir(parents=True)
    leak.write_text(json.dumps({'url': path}))
    hits = hf._person_free_hits(stage)
    assert len(hits) == 1
    assert re.fullmatch(r"\[path:[0-9a-f]{8}\]: rule=d hash=[0-9a-f]{8}", hits[0])


def test_template_vocabulary_matches_javascript():
    script = "import {templateWords} from './web/src/lib/personFree.mjs'; console.log(JSON.stringify([...templateWords()].sort()))"
    actual = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', script], cwd=ROOT))
    assert sorted(pf.template_words()) == actual
    assert not pf.handle_hits('System /system/tool', pf.build_handle_index(['system']))
    assert pf.handle_hits('github.com/system/tool', pf.build_handle_index(['system'])) == ['system']
