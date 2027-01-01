/** A tree the visitor marked, by its trunk, and how far its top stands above their roof. */
export interface Tree {
  lng: number
  lat: number
  aboveM: number
}
/** Starting height above the roof until they say otherwise. */
export const TREE_M = 2
