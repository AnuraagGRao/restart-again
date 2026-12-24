import type { RoomData } from "./Types.ts";
import { CH1_ROOMS } from "./levels/ch1.ts";
import { CH2_ROOMS } from "./levels/ch2.ts";
import { CH3_ROOMS } from "./levels/ch3.ts";
import { CH4_ROOMS } from "./levels/ch4.ts";
import { CH5_ROOMS } from "./levels/ch5.ts";
import { CH11_ROOMS } from "./levels/ch11.ts";
import { CH12_ROOMS } from "./levels/ch12.ts";
import { CH13_ROOMS } from "./levels/ch13.ts";
import { CH14_ROOMS } from "./levels/ch14.ts";
import { CH15_ROOMS } from "./levels/ch15.ts";
import { CH16_ROOMS } from "./levels/ch16.ts";
import { CH17_ROOMS } from "./levels/ch17.ts";
import { CH18_ROOMS } from "./levels/ch18.ts";
import { CH19_ROOMS } from "./levels/ch19.ts";
import { CH20_ROOMS } from "./levels/ch20.ts";

export { TILE_SIZE, cloneRoom } from "./levelHelper.ts";

export const ROOMS: RoomData[] = [
  ...CH1_ROOMS,
  ...CH2_ROOMS,
  ...CH3_ROOMS,
  ...CH4_ROOMS,
  ...CH5_ROOMS,
  ...CH11_ROOMS,
  ...CH12_ROOMS,
  ...CH13_ROOMS,
  ...CH14_ROOMS,
  ...CH15_ROOMS,
  ...CH16_ROOMS,
  ...CH17_ROOMS,
  ...CH18_ROOMS,
  ...CH19_ROOMS,
  ...CH20_ROOMS,
];
