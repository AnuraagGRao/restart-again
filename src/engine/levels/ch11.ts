import type { RoomData } from "../Types.ts";
import { buildRoom, popSpike, toggleSpike } from "../levelHelper.ts";

/**
 * CHAPTER 11: NEON DRIFT (Rooms 51–55)
 * Escalating precision platforming on a 30x17 tile grid (480x270px).
 *
 * Border invariant: row 0, row 16, col 0 and col 29 are always '#'.
 * Physics budget: jump peak ~2.8 tiles / flat reach ~5.6 tiles; spring ~5.5 tiles up.
 * Every long gap (>4 empty tiles) uses a spring/portal-free route, and every
 * two-tile climb has a one-tile gap so no wall-kick or dash is mandatory.
 */
export const CH11_ROOMS: RoomData[] = [
  // =========================================================================
  // ROOM 51: Neon Warmup — clean introduction jumps, one spike, one optional crystal
  // Path: S(3,14) -> hop floor spike(6,14) -> 3-tile spike gap -> 2-tile step up
  //       block(19..23, row 13) -> drop over one spike to exit P(27,14)
  // =========================================================================
  buildRoom({
    id: 51,
    name: "Neon Warmup",
    quip: "Four clean jumps. Mind the floor, it has opinions.",
    parTime: 16,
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
      "#...........C................#", // 11
      "#............................#", // 12
      "#..................#####.....#", // 13
      "#..S..^............#####...P.#", // 14
      "#########^^^######^#####^#####", // 15
      "##############################", // 16
    ],
  }),

  // =========================================================================
  // ROOM 52: Spike Corridor — alternating ceiling colonnades and open floor-spike bands
  // Left ceiling band (cols 5..8) is walked under; floor spike pairs at cols 10–11
  // and 15–16 are jumped in open sky; right ceiling band (cols 21..23) is walked under.
  // =========================================================================
  buildRoom({
    id: 52,
    name: "Spike Corridor",
    quip: "Floor spikes, ceiling teeth. Pick your moments.",
    parTime: 18,
    rows: [
      //012345678901234567890123456789
      "##############################", // 0
      "#...######.......########....#", // 1
      "#...######.......########....#", // 2
      "#...######.......########....#", // 3
      "#...######.......########....#", // 4
      "#...######.......########....#", // 5
      "#...######.......########....#", // 6
      "#...######.......########....#", // 7
      "#...######.......########....#", // 8
      "#...######.......########....#", // 9
      "#...######.......########....#", // 10
      "#....vvvv............vvv.....#", // 11
      "#............................#", // 12
      "#............................#", // 13
      "#.S.......^^...^^..........P.#", // 14
      "##############################", // 15
      "##############################", // 16
    ],
  }),

  // =========================================================================
  // ROOM 53: Gate Rhythm — three full-height walls with one-tile tunnels timed by
  // alternating beat gates (A/C on offset 0.0, B on offset 0.5, period 2.4s).
  // Safe pockets: cols 1–5, 8–10, 13–15, 18–28. Static double spike sits at 21–22.
  // =========================================================================
  buildRoom({
    id: 53,
    name: "Gate Rhythm",
    quip: "Three gates, one beat. Wait for the gap.",
    parTime: 20,
    rows: [
      //012345678901234567890123456789
      "##############################", // 0
      "#.....##...##...##...........#", // 1
      "#.....##...##...##...........#", // 2
      "#.....##...##...##...........#", // 3
      "#.....##...##...##...........#", // 4
      "#.....##...##...##...........#", // 5
      "#.....##...##...##...........#", // 6
      "#.....##...##...##...........#", // 7
      "#.....##...##...##...........#", // 8
      "#.....##...##...##...........#", // 9
      "#.....##...##...##...........#", // 10
      "#.....##...##...##...........#", // 11
      "#.....##...##...##...........#", // 12
      "#.....##...##...##...........#", // 13
      "#..S.................^^....P.#", // 14
      "##############################", // 15
      "##############################", // 16
    ],
    toggleSpikes: [
      // Gate A (tunnel cols 6–7): active first half of each 2.4s beat
      toggleSpike(6, 14, "up", 2.4, 0.0, 0.45),
      toggleSpike(7, 14, "up", 2.4, 0.0, 0.45),
      // Gate B (tunnel cols 11–12): opposite beat so you pause in the pocket
      toggleSpike(11, 14, "up", 2.4, 0.5, 0.45),
      toggleSpike(12, 14, "up", 2.4, 0.5, 0.45),
      // Gate C (tunnel cols 16–17): back on Gate A's beat
      toggleSpike(16, 14, "up", 2.4, 0.0, 0.45),
      toggleSpike(17, 14, "up", 2.4, 0.0, 0.45),
    ],
  }),

  // =========================================================================
  // ROOM 54: Compact Checkpoint — short vertical gauntlet with a mid-room beacon.
  // Ground row 15 -> Platform A (top row 13, cols 8–12) with K(10,12)
  // -> Platform B (top row 11, cols 14–17) -> Platform C (top row 9, cols 19–28)
  // with exit P(27,8). All rises are 2 tiles with a 1-tile gap; pop spikes retract.
  // =========================================================================
  buildRoom({
    id: 54,
    name: "Compact Checkpoint",
    quip: "Short climb, sharp surprises. The beacon is yours.",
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
      "#..........................P.#", // 8
      "#..................###########", // 9
      "#............................#", // 10
      "#.............####...........#", // 11
      "#.........K...####...........#", // 12
      "#.......#####.####.###########", // 13
      "#.S.....#####.####.###########", // 14
      "##############################", // 15
      "##############################", // 16
    ],
    popSpikes: [
      // Floor ambush on the spawn stretch: telegraphs well before col 6, retracts
      popSpike(6, 14, "up", 3, 12, 3, 3, 0.08, 0.6),
      // Platform A edge snap: triggers around K, sits on col 12 (jump from col 10/11)
      popSpike(12, 12, "up", 9, 10, 2, 3, 0.08, 0.5),
      // Platform B edge snap before the last 2-tile hop onto Platform C
      popSpike(16, 10, "up", 14, 8, 2, 3, 0.08, 0.5),
    ],
  }),

  // =========================================================================
  // ROOM 55: Neon Finale — precision capstone before Glint Sprite.
  // S(2,14) -> 3-tile spike pit -> pop-spike floor -> Spring U(13,14)
  // -> checkpoint tower top row 10 (cols 15–21, K at 17,9) -> 1-tile gap + 2-tile rise
  // -> platform top row 8 (cols 23–25) -> Spring U(25,7) -> exit platform
  // top row 3 (cols 26–28) with P(27,2). Spring launches are 5 tiles up (~18px clear).
  // =========================================================================
  buildRoom({
    id: 55,
    name: "Neon Finale",
    quip: "Springs, spikes, and one last ledge before Glint.",
    parTime: 30,
    rows: [
      //012345678901234567890123456789
      "##############################", // 0
      "#............................#", // 1
      "#..........................P.#", // 2
      "#.........................####", // 3
      "#.........................####", // 4
      "#.........................####", // 5
      "#............................#", // 6
      "#........................U...#", // 7
      "#......................###...#", // 8
      "#................K...........#", // 9
      "#..............#######.###...#", // 10
      "#..............#######.###...#", // 11
      "#..............#######.###...#", // 12
      "#..............#######.###...#", // 13
      "#.S..........U.#######.###...#", // 14
      "######^^^#####^#######^^^^^^^#", // 15
      "##############################", // 16
    ],
    popSpikes: [
      // Landing-floor ambush between the first spike pit and the launch spring
      popSpike(11, 14, "up", 9, 12, 2, 3, 0.08, 0.5),
    ],
  }),
];
