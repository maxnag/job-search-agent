/**
 * One web search of the discovery: a query and the page of its results
 */
export interface IDiscoveryStep {
  /**
   * Text of the query
   *
   * @var {string}
   */
  readonly query: string;

  /**
   * Page of the results, from 0
   *
   * @var {number}
   */
  readonly page: number;
}
