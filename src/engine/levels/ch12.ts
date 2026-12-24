import type { RoomData } from "../Types.ts";
import { buildRoom, toggleSpike } from "../levelHelper.ts";

/**
 * CHAPTER 12: SHORT-HOP CIRCUIT (Rooms 56–60)
 * Zero-inertia short-hop threading under low ceilings, alternating floor/ceiling
 * spike bands, spring + toggle rhythms, and midpoint dash-crystal taps.
 *
 * Border invariant: row 0, row 16, col 0 and col 29 are always '#'.
 * Aligned floor/ceiling spike columns leave a 38px vertical band: a tapped
 * short hop (13–37px rise) clears both, a full jump (45.5px) bonks the ceiling teeth.
 */
export const CH12_ROOMS: RoomData[] = [
  // =========================================================================
  // ROOM 56: Short-Hop Circuit — low slab ceiling with five aligned spike threads.
  // Slab rows 1–10 spans cols 4–24; paired floor/ceiling spikes at
  // cols 6, 10, 15, 19, 23. Landing zones: 7–9, 11–14 (K at 12), 16–18, 20–22, 24–28.
  // S(2,14), P(27,14). Tap jump over each pair; do not full-jump under a 'v'.
  // =========================================================================
  buildRoom({
    id: 56,
    name: "Short-Hop Circuit",
    quip: "Tap jump, stay low, thread the needle.",
    parTime: 22,
    rows: [
      //012345678901234567890123456789
      "##############################", // 0
      "#...#####################....#", // 1
      "#...#####################....#", // 2
      "#...#####################....#", // 3
      "#...#####################....#", // 4
      "#...#####################....#", // 5
      "#...#####################....#", // 6
      "#...#####################....#", // 7
      "#...#####################....#", // 8
      "#...#####################....#", // 9
      "#...#####################....#", // 10
      "#.....v...v....v...v...v.....#", // 11
      "#............................#", // 12
      "#............................#", // 13
      "#.S...^...^.K..^...^...^...P.#", // 14
      "##############################", // 15
      "##############################", // 16
    ],
  }),

  // =========================================================================
  // ROOM 57: Alternating Current — floor spikes, ceiling band, spring launch, thread.
  // Left slab (cols 3–9) shades a 2-tile floor spike pair at cols 5–6; ceiling
  // teeth hang at cols 8–9 and are walked under. Spring U(10,14) clears the 6-tile
  // spike pit (cols 11–16) to ground cols 17–28. Right slab (cols 18–24) has
  // ceiling teeth at col 20 (aligned with floor spike col 20) and cols 22–23.
  // =========================================================================
  buildRoom({
    id: 57,
    name: "Alternating Current",
    quip: "Floor, ceiling, floor. The spring does the rest.",
    parTime: 26,
    rows: [
      //012345678901234567890123456789
      "##############################", // 0
      "#..#######........#######....#", // 1
      "#..#######........#######....#", // 2
      "#..#######........#######....#", // 3
      "#..#######........#######....#", // 4
      "#..#######........#######....#", // 5
      "#..#######........#######....#", // 6
      "#..#######........#######....#", // 7
      "#..#######........#######....#", // 8
      "#..#######........#######....#", // 9
      "#..#######........#######....#", // 10
      "#.......vv..........v.vv.....#", // 11
      "#............................#", // 12
      "#............................#", // 13
      "#.S..^^...U.........^......P.#", // 14
      "###########^^^^^^#############", // 15
      "##############################", // 16
    ],
  }),

  // =========================================================================
  // ROOM 58: Spring Chorus — two timed tunnel gates and two springs in rhythm.
  // Gate A wall cols 5–6 (offset 0.0) -> pocket 7–9 -> Spring U(10,14) over
  // 5-tile spike pit (cols 11–15) -> pocket 16–17 -> Gate B wall cols 18–19
  // (offset 0.5, period 2.2s) -> pocket 20–23 -> Spring U(24,14) -> exit
  // platform top row 10 (cols 25–28) with P(27,9).
  // =========================================================================
  buildRoom({
    id: 58,
    name: "Spring Chorus",
    quip: "Two springs, two gates, zero wasted steps.",
    parTime: 24,
    rows: [
      //012345678901234567890123456789
      "##############################", // 0
      "#....##...........##.........#", // 1
      "#....##...........##.........#", // 2
      "#....##...........##.........#", // 3
      "#....##...........##.........#", // 4
      "#....##...........##.........#", // 5
      "#....##...........##.........#", // 6
      "#....##...........##.........#", // 7
      "#....##...........##.........#", // 8
      "#....##...........##.......P.#", // 9
      "#....##...........##.....#####", // 10
      "#....##...........##.....#####", // 11
      "#....##...........##.....#####", // 12
      "#....##...........##.....#####", // 13
      "#.S.......U.............U#####", // 14
      "###########^^^^^##############", // 15
      "##############################", // 16
    ],
    toggleSpikes: [
      // Gate A (cols 5–6): opens after the first 1.21s window of the 2.2s cycle
      toggleSpike(5, 14, "up", 2.2, 0.0, 0.45),
      toggleSpike(6, 14, "up", 2.2, 0.0, 0.45),
      // Gate B (cols 18–19): opposite half-beat, opens as the first spring lands
      toggleSpike(18, 14, "up", 2.2, 0.5, 0.45),
      toggleSpike(19, 14, "up", 2.2, 0.5, 0.45),
    ],
  }),

  // =========================================================================
  // ROOM 59: Crystal Stitch — dash-crystal taps bridge two 6-tile spike gaps.
  // S(2,14) -> jump from col 6, tap C(10,11) near apex, dash to island cols 13–18.
  // Island has slab rows 1–10 (cols 13–18) with aligned floor/ceiling spike col 16
  // for one short-hop thread. Then jump from col 18, tap C(22,11), dash to exit
  // island cols 25–28 with P(27,14). Both gaps are also clearable with one plain
  // jump + air dash, so the crystal taps are a safety reset rather than a trap.
  // =========================================================================
  buildRoom({
    id: 59,
    name: "Crystal Stitch",
    quip: "Tap the crystal mid-air and stitch the gap shut.",
    parTime: 24,
    rows: [
      //012345678901234567890123456789
      "##############################", // 0
      "#............######..........#", // 1
      "#............######..........#", // 2
      "#............######..........#", // 3
      "#............######..........#", // 4
      "#............######..........#", // 5
      "#............######..........#", // 6
      "#............######..........#", // 7
      "#............######..........#", // 8
      "#............######..........#", // 9
      "#............######..........#", // 10
      "#.........C.....v.....C......#", // 11
      "#............................#", // 12
      "#............................#", // 13
      "#.S.............^..........P.#", // 14
      "#######^^^^^^######^^^^^^#####", // 15
      "##############################", // 16
    ],
  }),

  // =========================================================================
  // ROOM 60: Final Thread — capstone before Loom of Lanes.
  // S(2,14) -> short-hop slab threads at cols 5 and 8 -> K(11,14) -> toggle tunnel
  // cols 12–13 (1-tile tall, period 2.0s) -> Spring U(14,14) over 6-tile spike pit
  // (cols 15–20), tapping C(18,8) at the arc -> island cols 21–24 -> hop over
  // single spike col 25 -> exit platform cols 26–28 with P(27,14).
  // =========================================================================
  buildRoom({
    id: 60,
    name: "Final Thread",
    quip: "Hops, gate, launch, crystal. Then Loom waits.",
    parTime: 30,
    rows: [
      //012345678901234567890123456789
      "##############################", // 0
      "#..#######..##...............#", // 1
      "#..#######..##...............#", // 2
      "#..#######..##...............#", // 3
      "#..#######..##...............#", // 4
      "#..#######..##...............#", // 5
      "#..#######..##...............#", // 6
      "#..#######..##...............#", // 7
      "#..#######..##....C..........#", // 8
      "#..#######..##...............#", // 9
      "#..#######..##...............#", // 10
      "#....v..v...##...............#", // 11
      "#...........##...............#", // 12
      "#...........##...............#", // 13
      "#.S..^..^..K..U............P.#", // 14
      "###############^^^^^^####^####", // 15
      "##############################", // 16
    ],
    toggleSpikes: [
      // Tunnel gate (cols 12–13): opens for 1.1s every 2.0s cycle
      toggleSpike(12, 14, "up", 2.0, 0.0, 0.45),
      toggleSpike(13, 14, "up", 2.0, 0.0, 0.45),
    ],
  }),
];
