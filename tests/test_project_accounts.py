"""Project accounts are published like organization repositories.

The owner-types file on disk stays User. The loader applies the override.
"""
import json
from pathlib import Path

import pytest

from scripts import hf_upload_snapshot as hf
from scripts.person_free import classify_registry, load_owner_types

REPO = Path(__file__).resolve().parent.parent
SNAPSHOT = REPO / "data" / "snapshots" / "2026-10-03" / "snapshot.json"

# Every system whose name is masked, reviewed one by one. Entity ids only: never write
# a name or a login here. A count cannot tell a personal name from an organization that
# moved, so the set is compared in both directions (governance/PROJECT-ACCOUNTS-ADDENDUM-2026-12-27.md).
REVIEWED_MASKED = frozenset({
    # Standalone handles, audit 2026-10-05 and 2026-12-16.
    "e_33CWR7PEWV8", "e_36TP847274S", "e_5DH0W0KKMD6", "e_7DMV2WTSBKJ", "e_829ME9NJC4N",
    "e_CWPNYQ12XS1", "e_DTTS569XR58", "e_J64DJ64DX9R", "e_RV88MF53RX3", "e_RYZNSTS8RB1",
    "e_XTWX3FQRKCG", "e_Z5TE67Z8W1X",
    # Compound names that repeat their own owner, audit 2026-12-16.
    "e_25NRZ6KAYTE", "e_C7XBRXBQQ1A", "e_P8DR6F4BC0K", "e_R60YV8ENRHB", "e_SZKD4NSDYWH",
    # Admitted after 2026-10-03, reviewed 2026-12-27: six User owners and one name that
    # equals an unrelated personal login. No positive organization evidence: they stay masked.
    "e_49MKMX7XF80", "e_63FWYSJGDB5", "e_JQ5QGB77PQV", "e_V6XKQH6GA92", "e_WNDDK91P7TZ",
    "e_YCSQMCVD2PT", "e_Z4ZGW3XQYGK",
})


def _latest_snapshot() -> Path:
    return max((REPO / "data" / "snapshots").glob("20??-??-??/snapshot.json"))


def _masked(snap: dict) -> set:
    # The exact neutral name only: a changed name that still carries the original is not a mask.
    masked = {entity["entity_id"] for entity in hf.project_person_free(snap)["entities"]
              if entity["name"] == f"System {entity['entity_id']}"}
    assert hf.project_person_free.last_stats["names_neutralized"] == len(masked)
    return masked


def _assert_masked_set(snap: dict, expected: set) -> None:
    masked = _masked(snap)
    present = {entity["entity_id"] for entity in snap["entities"]}
    unreviewed, opened = sorted(masked - expected), sorted((expected & present) - masked)
    assert not (unreviewed or opened), (
        f"reviewed as personal but now published by name: {opened}; "
        f"newly masked, not reviewed: {unreviewed}. A person: add the id to REVIEWED_MASKED. "
        "An organization that moved: add it to etl/project_accounts.json with a dated governance "
        "record, then lift its ids from web/src/data/archive-name-masks.json.")


def _accounts() -> dict:
    document = json.loads((REPO / "etl" / "project_accounts.json").read_text(encoding="utf-8"))
    return document["accounts"]


def _is_org_account(meta: dict) -> bool:
    # A live GitHub Organization listed so rule c's exemption covers it after an
    # organization-to-organization transfer (governance/PROJECT-ACCOUNTS-ADDENDUM-2026-12-05.md).
    return meta.get("github_owner_type") == "Organization"


def test_load_owner_types_marks_each_project_account():
    accounts = _accounts()
    assert len(accounts) == 13
    assert sum(_is_org_account(meta) for meta in accounts.values()) == 3
    # loaders match the lower-cased canonical owner; a mixed-case key would silently stay masked
    assert all(handle == handle.lower() for handle in accounts)
    registry = load_owner_types(REPO)
    raw = json.loads((REPO / "etl" / "owner_types.json").read_text(encoding="utf-8"))["repos"]
    for meta in accounts.values():
        repo = meta["repo"]
        entry = registry[repo]
        if _is_org_account(meta):
            assert isinstance(meta["github_account_id"], int) and meta["github_account_id"] > 0
            # The exemption names the former owner; the successor row keeps its own type.
            assert entry == raw[repo]
            continue
        assert entry["owner_type"] == "Organization"
        assert entry["github_owner_type"] == "User"
        assert entry["publication_basis"] == "project_account"
        assert entry["repo_id"] == raw[repo]["repo_id"]
        assert entry["full_name"] == raw[repo]["full_name"]
        assert raw[repo]["owner_type"] == "User"
        assert set(raw[repo]) == {"owner_type", "repo_id", "full_name"}


@pytest.mark.parametrize("path", [SNAPSHOT, _latest_snapshot()], ids=["frozen", "latest"])
def test_every_masked_name_was_reviewed(path):
    _assert_masked_set(json.loads(path.read_text(encoding="utf-8")), REVIEWED_MASKED)


def test_reviewed_list_and_project_accounts_do_not_overlap():
    assert not REVIEWED_MASKED & {meta["entity_id"] for meta in _accounts().values()}


def test_former_owner_rule_on_constant_examples():
    """Rule c on invented data: the outcome must not depend on the live registry."""
    registry = {
        "oldorg/oldorg": {"full_name": "neworg/oldorg", "owner_type": "Organization"},
        "someone/tool": {"full_name": "tool-team/tool", "owner_type": "Organization"},
        "person/person": {"full_name": "person/person", "owner_type": "User"},
        "steadyorg/steadyorg": {"full_name": "steadyorg/steadyorg", "owner_type": "Organization"},
    }
    assert classify_registry(registry).handles == {"oldorg", "someone", "person"}
    # A listed organization is public again; the two personal logins stay masked.
    assert classify_registry(registry, {"oldorg"}).handles == {"someone", "person"}


def test_projection_keeps_project_account_names():
    accounts = _accounts()
    snap = json.loads(SNAPSHOT.read_text(encoding="utf-8"))
    original = {entity["entity_id"]: entity for entity in snap["entities"]}
    projected = hf.project_person_free(snap)
    by_id = {entity["entity_id"]: entity for entity in projected["entities"]}
    # Rule c also covers former owners of rows that are now Organization-owned.
    assert by_id["e_RYZNSTS8RB1"]["name"] == "System e_RYZNSTS8RB1"
    assert by_id["e_RYZNSTS8RB1"]["slug"] == "e_ryznsts8rb1"
    # A compound name, slug and repository name that repeat the system's own personal owner.
    for entity_id in ("e_C7XBRXBQQ1A", "e_SZKD4NSDYWH", "e_P8DR6F4BC0K", "e_R60YV8ENRHB", "e_25NRZ6KAYTE"):
        assert by_id[entity_id]["name"] == f"System {entity_id}"
        assert by_id[entity_id]["slug"] == entity_id.lower()
        assert by_id[entity_id]["repository"]["repo_name"] is None
    # A hyphenated name that does not repeat its own personal owner stays public.
    for entity_id in ("e_34ZSW4G3AHD",):
        assert by_id[entity_id]["name"] == original[entity_id]["name"]
        assert by_id[entity_id]["slug"] == original[entity_id]["slug"]
        assert by_id[entity_id]["repository"]["repo_name"] == original[entity_id]["github_repo"].split('/')[1]
    for meta in accounts.values():
        entity_id = meta["entity_id"]
        assert by_id[entity_id]["name"] == original[entity_id]["name"]
    # Former owners of transferred Organization repositories, listed as known organizations.
    for entity_id in ("e_ZQ2MJNFAEZS", "e_9MRY4G46G78", "e_AMP13DFZ08V"):
        assert by_id[entity_id]["name"] == original[entity_id]["name"]


def test_empty_accounts_map_masks_exactly_the_listed_accounts(monkeypatch):
    monkeypatch.setattr("scripts.person_free.load_project_accounts", lambda _repo: {})
    snap = json.loads(SNAPSHOT.read_text(encoding="utf-8"))
    # Each listed account earns its place: without the map its name is masked.
    _assert_masked_set(snap, REVIEWED_MASKED | {meta["entity_id"] for meta in _accounts().values()})


def test_missing_accounts_file_leaves_user_types(tmp_path):
    raw = json.loads((REPO / "etl" / "owner_types.json").read_text(encoding="utf-8"))
    etl = tmp_path / "etl"
    etl.mkdir()
    (etl / "owner_types.json").write_text(json.dumps(raw), encoding="utf-8")
    registry = load_owner_types(tmp_path)
    for meta in _accounts().values():
        if _is_org_account(meta):
            continue
        entry = registry[meta["repo"]]
        assert entry["owner_type"] == "User"
        assert "github_owner_type" not in entry
        assert "publication_basis" not in entry


def test_organization_account_login_has_no_user_rows():
    """Tripwire: an Organization entry is exempt only while no User owns a row under its login."""
    raw = json.loads((REPO / "etl" / "owner_types.json").read_text(encoding="utf-8"))["repos"]
    for login, meta in _accounts().items():
        if not _is_org_account(meta):
            continue
        assert meta["login_now_held_by"]["github_owner_type"] == "Organization"
        for stored, entry in raw.items():
            if entry["full_name"].split("/")[0].lower() == login:
                assert entry["owner_type"] == "Organization", stored
