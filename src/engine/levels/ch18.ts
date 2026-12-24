import type { RoomData } from "../Types.ts";
import { buildRoom, saw, toggleSpike } from "../levelHelper.ts";

/**
 * CHAPTER 18: CEILING BREAKER (Rooms 86–90)
 * Low-ceiling spike waves, ceiling teeth over safe floor lanes, compact
 * toggle/saw timing rooms, and checkpoints. Every low ceiling keeps at least
 * 2 tiles (32px) of vertical clearance above the walkable floor.
 *
 * Grid: 30 cols (0..29) x 17 rows (0..16), TILE_SIZE = 16 (480x270).
 * Border: row 0, row 16, col 0, col 29 are all '#'.
 */
export const CH18_ROOMS: RoomData[] = [
  // 86. Low Beam Shuffle — low ceiling corridor; floor spikes sit under ceiling gaps, teeth guard safe lanes
  buildRoom({
    id: 86,
    name: "Low Beam Shuffle",
    quip: "Two tiles of headroom. Pick your hops like they're expensive.",
    parTime: 18,
    rows: [
      //012345678901234567890123456789
      "##############################", // 0
      "#............................#", // 1
      "#............................#", // 2
      "#............................#", // 3
      "#............................#", // 4
      "#............................#", // 5
      "#............................#", // 6
      "#............................#", // 7
      "#............................#", // 8
      "#............................#", // 9
      "#............................#", // 10
      "#............................#", // 11
      "#######...vv...vv...vv.......#", // 12
      "#............................#", // 13
      "#.S........................P.#", // 14
      "########^####^####^####^######", // 15
      "##############################", // 16
    ],
    // Floor spikes at cols 8, 13, 18, 23 line up with the open ceiling gaps
    // above cols 7..9, 12..14, 17..19, 22..24. Ceiling teeth sit over safe walks.
  }),

  // 87. Teeth & Tempo — toggle gate triplets + one floor-spike hop under ceiling teeth + checkpoint
  buildRoom({
    id: 87,
    name: "Teeth & Tempo",
    quip: "The ceiling bites. The floor keeps the beat.",
    parTime: 22,
    rows: [
      //012345678901234567890123456789
      "##############################", // 0
      "#............................#", // 1
      "#............................#", // 2
      "#............................#", // 3
      "#............................#", // 4
      "#............................#", // 5
      "#............................#", // 6
      "#............................#", // 7
      "#............................#", // 8
      "#............................#", // 9
      "#............................#", // 10
      "#............................#", // 11
      "##########...####vvv####.....#", // 12
      "#............................#", // 13
      "#.S...............K........P.#", // 14
      "###########^##################", // 15
      "##############################", // 16
    ],
    toggleSpikes: [
      // Gate A (cols 5..7) on Beat 0
      toggleSpike(5, 14, "up", 2.2, 0.0, 0.45),
      toggleSpike(6, 14, "up", 2.2, 0.0, 0.45),
      toggleSpike(7, 14, "up", 2.2, 0.0, 0.45),
      // Gate B (cols 14..16) on Beat 0.5
      toggleSpike(14, 14, "up", 2.2, 0.5, 0.45),
      toggleSpike(15, 14, "up", 2.2, 0.5, 0.45),
      toggleSpike(16, 14, "up", 2.2, 0.5, 0.45),
      // Gate C (cols 21..23) on Beat 0
      toggleSpike(21, 14, "up", 2.2, 0.0, 0.45),
      toggleSpike(22, 14, "up", 2.2, 0.0, 0.45),
      toggleSpike(23, 14, "up", 2.2, 0.0, 0.45),
    ],
    // Floor spike at col 11 hops through the open ceiling gap at cols 10..12.
    // Ceiling teeth at cols 17..19 hang over the checkpoint lane; walk, don't jump.
  }),

  // 88. Pocket Between Blades — toggle gate -> vertical saw -> low-ceiling checkpoint pocket -> saw -> exit
  buildRoom({
    id: 88,
    name: "Pocket Between Blades",
    quip: "Two saws, one safe pocket, zero sympathy.",
    parTime: 22,
    rows: [
      //012345678901234567890123456789
      "##############################", // 0
      "#............................#", // 1
      "#............................#", // 2
      "#............................#", // 3
      "#............................#", // 4
      "#............................#", // 5
      "#............................#", // 6
      "#............................#", // 7
      "#............................#", // 8
      "#............................#", // 9
      "#............................#", // 10
      "#............................#", // 11
      "########....####....#vv#.....#", // 12
      "#............................#", // 13
      "#.S...........K............P.#", // 14
      "##############################", // 15
      "##############################", // 16
    ],
    toggleSpikes: [
      // Two-tile timing gate at the end of the first low-ceiling corridor.
      toggleSpike(5, 14, "up", 2.2, 0.0, 0.45),
      toggleSpike(6, 14, "up", 2.2, 0.0, 0.45),
    ],
    saws: [
      // Open-ceiling saw shafts: cross cols 10 and 17 when each blade is high.
      saw(10, 5, 10, 14, 72, 0.0, 7),
      saw(17, 5, 17, 14, 72, 0.5, 7),
    ],
    // Low-ceiling pockets at cols 1..7 (gate), 12..15 (checkpoint), 20..23 (teeth over safe lane).
    // Open shafts at cols 8..11 and 16..19 let the vertical saws sweep safely.
  }),

  // 89. Ceiling Needle — three hop corridors separated by teeth-guarded toggle safe lanes + checkpoint
  buildRoom({
    id: 89,
    name: "Ceiling Needle",
    quip: "Bite the beat, hop the gaps, never trust a full jump.",
    parTime: 24,
    rows: [
      //012345678901234567890123456789
      "##############################", // 0
      "#............................#", // 1
      "#............................#", // 2
      "#............................#", // 3
      "#............................#", // 4
      "#............................#", // 5
      "#............................#", // 6
      "#............................#", // 7
      "#............................#", // 8
      "#............................#", // 9
      "#............................#", // 10
      "#............................#", // 11
      "######...vv...vvv...vvvvv....#", // 12
      "#............................#", // 13
      "#.S..........K.............P.#", // 14
      "#######^####^#####^###########", // 15
      "##############################", // 16
    ],
    toggleSpikes: [
      // Safe lane 1 (cols 9..10) on Beat 0
      toggleSpike(9, 14, "up", 2.2, 0.0, 0.45),
      toggleSpike(10, 14, "up", 2.2, 0.0, 0.45),
      // Safe lane 2 (cols 14..16) on Beat 0.5
      toggleSpike(14, 14, "up", 2.2, 0.5, 0.45),
      toggleSpike(15, 14, "up", 2.2, 0.5, 0.45),
      toggleSpike(16, 14, "up", 2.2, 0.5, 0.45),
      // Safe lane 3 (cols 21..23) on Beat 0
      toggleSpike(21, 14, "up", 2.2, 0.0, 0.45),
      toggleSpike(22, 14, "up", 2.2, 0.0, 0.45),
      toggleSpike(23, 14, "up", 2.2, 0.0, 0.45),
    ],
    // Floor spikes at cols 7, 12, 18 under open ceiling gaps at cols 6..8, 11..13, 17..19.
    // Ceiling teeth over cols 9..10, 14..16, 20..24 shield the timed floor lanes.
  }),

  // 90. The Last Low Road — full Ch18 exam: two toggle beats, two saw shafts, floor hop, two checkpoints
  buildRoom({
    id: 90,
    name: "The Last Low Road",
    quip: "Everything the ceiling has left. Finish it on your feet.",
    parTime: 36,
    rows: [
      //012345678901234567890123456789
      "##############################", // 0
      "#............................#", // 1
      "#............................#", // 2
      "#............................#", // 3
      "#............................#", // 4
      "#............................#", // 5
      "#............................#", // 6
      "#............................#", // 7
      "#............................#", // 8
      "#............................#", // 9
      "#............................#", // 10
      "#............................#", // 11
      "########....####v...vv...vv..#", // 12
      "#............................#", // 13
      "#.S...........K.........K..P.#", // 14
      "##################^###########", // 15
      "##############################", // 16
    ],
    toggleSpikes: [
      // Opening gate under the spawn low ceiling (cols 6..7), Beat 0
      toggleSpike(6, 14, "up", 2.2, 0.0, 0.45),
      toggleSpike(7, 14, "up", 2.2, 0.0, 0.45),
      // Mid gate under ceiling teeth (cols 20..21), Beat 0.5
      toggleSpike(20, 14, "up", 2.2, 0.5, 0.45),
      toggleSpike(21, 14, "up", 2.2, 0.5, 0.45),
    ],
    saws: [
      // Saw shaft 1 (open ceiling cols 8..11) and Saw shaft 2 (open ceiling cols 22..24).
      saw(10, 5, 10, 14, 78, 0.0, 7),
      saw(23, 5, 23, 14, 78, 0.5, 7),
    ],
    // Floor spike at col 18 hops through the open ceiling gap at cols 17..19.
    // Checkpoints at cols 14 and 24; P sits under open sky at col 27.
  }),
];
