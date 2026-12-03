/**
 * Why adding a source failed, as the form tells the owner: no link, not an http(s) link, a name too long, a board
 * or a page not read, anything else
 */
export enum SourceAddErrorEnum {
  URL_REQUIRED = 'urlRequired',
  URL_INVALID = 'urlInvalid',
  NAME_TOO_LONG = 'nameTooLong',
  BOARD_UNREADABLE = 'boardUnreadable',
  PAGE_UNREADABLE = 'pageUnreadable',
  FAILED = 'failed'
}
