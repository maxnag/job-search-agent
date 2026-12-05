/**
 * What became of a handled e-mail: `moved` — marked as read and moved to the done folder; `seen` — marked, no done
 * folder is set; `seen_no_move` — marked, the server cannot move in one command
 */
export enum JobMailArchiveEnum {
  MOVED = 'moved',
  SEEN = 'seen',
  SEEN_NO_MOVE = 'seen_no_move'
}
