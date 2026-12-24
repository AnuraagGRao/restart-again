import type { RoomData } from "./Types.ts";
import { CH1_ROOMS } from "./levels/ch1.ts";
import { CH2_ROOMS } from "./levels/ch2.ts";
import { CH3_ROOMS } from "./levels/ch3.ts";
import { CH4_ROOMS } from "./levels/ch4.ts";
import { CH5_ROOMS } from "./levels/ch5.ts";

export { TILE_SIZE, cloneRoom } from "./levelHelper.ts";

export const ROOMS: RoomData[] = [
  ...CH1_ROOMS,
  ...CH2_ROOMS,
  ...CH3_ROOMS,
  ...CH4_ROOMS,
  ...CH5_ROOMS,
];
