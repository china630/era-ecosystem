export class TicketPaymentRouteError extends Error {
  readonly httpStatus: number;
  readonly code: string;

  constructor(message: string, httpStatus: number, code: string) {
    super(message);
    this.name = "TicketPaymentRouteError";
    this.httpStatus = httpStatus;
    this.code = code;
  }
}

export class ManagerPinError extends Error {
  readonly code: "MANAGER_PIN_REQUIRED" | "INVALID_MANAGER_PIN";

  constructor(code: "MANAGER_PIN_REQUIRED" | "INVALID_MANAGER_PIN") {
    super(code === "MANAGER_PIN_REQUIRED" ? "Manager PIN required" : "Invalid manager PIN");
    this.name = "ManagerPinError";
    this.code = code;
  }
}