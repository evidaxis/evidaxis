# Axis 3 deps v2h.1 - amendment of the relative-coverage reference (2026-12-28)

> status: FIXED 2026-12-28, before the snapshot of 2027-01-02. Amends one reference value in the
> data-sanity gate of `AXIS3-DEPS-V2H1-SUPERSESSION-2026-07-21.md`, which is retained unchanged.
> Closes the open item of the 2026-12-28 entry in `AXIS3-DEPS-V2H-LIVE-LOG.md`.

## Clause amended

The relative-coverage rule of `collectors/data_sanity_gate.py`: a partition is INVALID_COVERAGE when
its matched count is below 0.90 x the median matched count **of the whole series**.

## Why

Matched counts are comparable only within one panel, and the series holds three. The capture manifests
record them in `panel_manifest_sha256`:

| Panel | Partitions | Matched / panel rows |
|---|---|---|
| frozen v2h.1 (`026eaa45377a`) | 2026-03-16 to 2026-10-05, 29 | 62-74 / 90-100, the two known-bad 46 and 50 / 90 |
| m4 before the catch-up (`m4:a1442cdecb82`) | 2026-10-12, one | 57 / 79 |
| m4 after the catch-up (`m4:ff9c3092a21f`) | from 2026-10-19, 10 so far | 1200-1220 / 2432 |

As partitions of the third panel accumulated, the median of the series moved from 63 to 64 and the bound
from 56.7 to 57.6. On 2026-12-28 the gate therefore rejected 2026-10-12 (57), CLEAN in every tact since
2026-10-26, although its data had not changed. Once the third panel became the majority, the same rule would have
rejected every partition of the first two.

## What replaces it

The reference is the median **within the panel epoch** of the partition. The epoch is the panel hash in the
capture manifest, not a date written in code. A partition without a manifest, or captured under two
panels, stops the gate. Every check artifact now lists the median and the number of partitions of each
epoch in `coverage_reference`. Check version: `data_sanity_gate_2`; the calibration procedure stays `_1`.

## Correction to the open item

The 2026-12-28 log entry proposed two epochs, "pre-m4 / m4", and counted 2026-10-12 as pre-m4. That is
wrong: 2026-10-12 is the first m4 partition (log entry of 2026-10-19), and the large step came one week
later with `AXIS3-PANEL-CATCHUP-2026-10-19.md`. Under a split at the m4 activation, 57 would be compared
with about 1,207 and rejected again. The split follows the recorded panel hash instead.

## Decided after the outcome was visible

The failed check and the evaluation computed on it had been seen before this change. The limits on that
freedom: the epochs come from hashes recorded at capture time, no threshold was changed, and the evaluation
for 2026-12-14 gives the same six criteria, voting count and rising set with 2026-10-12 excluded (the
withheld run) and included (the official run). The owner approved the amendment on 2026-12-28.

## Checked

- Kill-bar PASS: flagged exactly 2026-06-11 and 2026-06-15.
- No final status in the 21 earlier committed checks of this calibration changes.
- New tests fail when the single whole-series median is restored.

## What does not change

The factor 0.90 and the calibration artifact `sanity-calibration-3e51319d9817.json`, the floor of 30, the
reversal rule, the evaluation criteria, the panels, and every earlier observation and artifact.

## Known limits

- An epoch with one partition is its own reference, so the relative rule cannot reject it. This is the case
  of 2026-10-12. The floor of 30 and the reversal rule still apply to it, and its matched share (57 / 79,
  72%) is in line with the preceding partition (64 / 90, 71%). Any future panel change starts with such a week.
- `--calibrate` still computes one median over the whole series. It is not run: the calibration is frozen.
  It must get the same split before any new calibration.
