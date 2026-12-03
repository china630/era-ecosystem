/** Domain error carrying a stable machine code + HTTP status for LIS controllers. */
export class LisConnectorServiceError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    message?: string,
  ) {
    super(message ?? code);
  }
}