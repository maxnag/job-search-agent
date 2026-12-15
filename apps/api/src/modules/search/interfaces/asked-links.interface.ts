/**
 * Links given to the LLM, by what the memory knew of them
 */
export interface IAskedLinks {
  /**
   * Links whose URL the memory does not have
   *
   * @var {number}
   */
  readonly askedNew: number;

  /**
   * Links whose URL the memory has with another hash — their text or the text around them changed
   *
   * @var {number}
   */
  readonly askedChanged: number;
}
