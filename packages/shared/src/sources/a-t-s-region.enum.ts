/**
 * Region of an applicant tracking system that keeps its own boards: the same board name in another region is another
 * board, read through the API of that region. A host that only mirrors the boards of the main region is not a region
 */
export enum ATSRegionEnum {
  EU = 'eu',
  MAIN = 'main'
}
