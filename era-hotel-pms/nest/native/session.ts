import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";

export const HOTEL_SESSION_KEY = "__hotelSession" as const;

export type HotelRequest = Request & {
  [HOTEL_SESSION_KEY]?: SatelliteStaffSessionPayload;
};
