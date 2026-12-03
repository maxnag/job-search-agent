/**
 * Codes of a failed call of a `jobs-db` tool — the first word of the error the client sees
 */
export enum JobsDBErrorCodeEnum {
  SOURCE_BOARD_UNREADABLE = 'SOURCE_BOARD_UNREADABLE',
  SOURCE_NOT_FOUND = 'SOURCE_NOT_FOUND',
  SOURCE_PAGE_UNREADABLE = 'SOURCE_PAGE_UNREADABLE',
  SOURCE_URL_INVALID = 'SOURCE_URL_INVALID',
  VACANCY_NOT_FOUND = 'VACANCY_NOT_FOUND',
  TOOL_FAILED = 'TOOL_FAILED'
}
