/**
 * Codes of the errors any REST route answers a request with before its own code runs: one it cannot read, one that did
 * not come from this machine or its web UI
 */
export enum RequestErrorCodeEnum {
  REQUEST_INVALID = 'REQUEST_INVALID',
  REQUEST_FORBIDDEN = 'REQUEST_FORBIDDEN'
}
