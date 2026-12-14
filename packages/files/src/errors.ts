/** A failure whose message is written for the person, not the programmer. */
export class FileProblem extends Error {
  override name = 'FileProblem';
}
