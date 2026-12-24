import type { RoomData } from "../Types.ts";
import { buildRoom, popSpike, saw, toggleSpike } from "../levelHelper.ts";

/**
 * CHAPTER 17: KAIZO ENGINE (Rooms 81–85)
 * Hybrid Kaizo flow — wall-kicks, crystal resets, fast-fall drops,
 * crumble bridges, and toggle timing. Every trick is readable from platforms.
 *
 * Grid: 30 cols (0..29) x 17 rows (0..16), TILE_SIZE = 16 (480x270).
 * Border: row 0, row 16, col 0, col 29 are all '#'.
 */
export const CH17_ROOMS: RoomData[] = [
  // 81. Kaizo Handshake — wall-kick chimney -> crystal dash gap -> crumble exit bridge
  buildRoom({
    id: 81,
    name: "Kaizo Handshake",
    quip: "Climb the walls. Trust the diamond. Mind the missing floor.",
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
      "#.............C..............#", // 7
      "#............................#", // 8
      "#.......####.....####......P.#", // 9
      "#....#...............BBBBB####", // 10
      "#....#.......................#", // 11
      "#....#.......................#", // 12
      "#....#.......................#", // 13
      "#.S..#.......................#", // 14
      "######^^^^^^^^^^^^^^^^^^^^^^^#", // 15
      "##############################", // 16
    ],
    // Crystal at (14,7): dash right across the 5-tile spike gap to the landing platform.
  }),

  // 82. Fast-Fall Funnel — crumble landing -> ceiling teeth -> crystal -> fast-fall drop
  buildRoom({
    id: 82,
    name: "Fast-Fall Funnel",
    quip: "Let gravity do the cardio. Do not jump into the teeth.",
    parTime: 20,
    rows: [
      //012345678901234567890123456789
      "##############################", // 0
      "#..........vvv...............#", // 1
      "#.S..........................#", // 2
      "#######......................#", // 3
      "#............................#", // 4
      "#........#BBB#........vv.....#", // 5
      "#...............C............#", // 6
      "#.................####.......#", // 7
      "#............................#", // 8
      "#.........................P..#", // 9
      "#.......................######", // 10
      "#............................#", // 11
      "#............................#", // 12
      "#............................#", // 13
      "#............................#", // 14
      "#^^^^^^^^^^^^^^^^^^^^^^^^^^^^#", // 15
      "##############################", // 16
    ],
    popSpikes: [
      // Ambush on the mid landing (col 20); triggered as you touch the crystal at col 16.
      popSpike(20, 6, "up", 15, 5, 2, 2, 0.12),
    ],
    // Crystal at (16,6) refills the air dash for the 4-tile gap to the landing at col 18.
    // Ceiling spikes at row 5 over cols 22..23 punish jumping off the ledge; fast-fall instead.
  }),

  // 83. Chimney Tempo — wall-kick shaft with alternating toggle faces -> crystal gap -> exit
  buildRoom({
    id: 83,
    name: "Chimney Tempo",
    quip: "Kick left, kick right. The walls are keeping time.",
    parTime: 24,
    rows: [
      //012345678901234567890123456789
      "##############################", // 0
      "#............................#", // 1
      "#............................#", // 2
      "#............................#", // 3
      "#............................#", // 4
      "#..............C..........P..#", // 5
      "#......................#######", // 6
      "#.........####....####.......#", // 7
      "#...#...#....................#", // 8
      "#...#...#....................#", // 9
      "#...#...#....................#", // 10
      "#...#...#....................#", // 11
      "#...#...#....................#", // 12
      "#...#...#....................#", // 13
      "#...#.S.#....................#", // 14
      "##########^^^^^^^^^^^^^^^^^^^#", // 15
      "##############################", // 16
    ],
    toggleSpikes: [
      // Left shaft face (cols 5, rows 11..12) on Beat A
      toggleSpike(5, 12, "right", 2.2, 0.0, 0.45),
      toggleSpike(5, 11, "right", 2.2, 0.0, 0.45),
      // Right shaft face (col 7, rows 9..10) on Beat B
      toggleSpike(7, 10, "left", 2.2, 0.5, 0.45),
      toggleSpike(7, 9, "left", 2.2, 0.5, 0.45),
    ],
    // Crystal at (15,5) sits above the 4-tile gap between the row-7 platforms.
  }),

  // 84. Toggle Treadmill — crumble bridge -> toggle-guarded platform -> saw timing -> crystal -> exit
  buildRoom({
    id: 84,
    name: "Toggle Treadmill",
    quip: "When the gate sleeps, you sprint. When it wakes, you wait.",
    parTime: 26,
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
      "#......................C...P.#", // 10
      "#........................#####", // 11
      "#...............####.........#", // 12
      "#.........BBBB...............#", // 13
      "#.S..........................#", // 14
      "#########^^^^^^^^^^^^^^^^^^^^#", // 15
      "##############################", // 16
    ],
    toggleSpikes: [
      // Two-tile gate on the row-12 platform; edges (cols 16 and 19) stay safe.
      toggleSpike(17, 11, "up", 2.0, 0.0, 0.45),
      toggleSpike(18, 11, "up", 2.0, 0.0, 0.45),
    ],
    saws: [
      // Vertical saw guarding the jump from the platform to the crystal at (23,10).
      saw(20, 7, 20, 13, 72, 0.0, 7),
    ],
  }),

  // 85. Gauntlet Before the Ronin — crumble opener, checkpoint platform, wall-kick shaft, exit climb
  buildRoom({
    id: 85,
    name: "Gauntlet Before the Ronin",
    quip: "Walls, glass, and crumble. Rush Ronin is watching the exit.",
    parTime: 32,
    rows: [
      //012345678901234567890123456789
      "##############################", // 0
      "#............................#", // 1
      "#............................#", // 2
      "#............................#", // 3
      "#............................#", // 4
      "#............................#", // 5
      "#..........................P.#", // 6
      "#........................#####", // 7
      "#..................#...#.....#", // 8
      "#..................#.C.#.....#", // 9
      "#..................#...#.....#", // 10
      "#...............K..#...#.....#", // 11
      "#.............####.#...#.....#", // 12
      "#........BBBB................#", // 13
      "#.S..........................#", // 14
      "########^^^^^^^^^^#######^^^^#", // 15
      "##############################", // 16
    ],
    toggleSpikes: [
      // Shaft climb: left face on Beat A, right face on Beat B; center lane is safe.
      toggleSpike(20, 11, "right", 2.0, 0.0, 0.45),
      toggleSpike(20, 10, "right", 2.0, 0.0, 0.45),
      toggleSpike(22, 9, "left", 2.0, 0.5, 0.45),
      toggleSpike(22, 8, "left", 2.0, 0.5, 0.45),
    ],
    // Crystal at (21,9) refills the dash mid-climb; walls at cols 19 and 23 are rows 8..12.
  }),
];
