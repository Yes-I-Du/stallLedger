export class ApiException extends Error {
  code: string;
  statusCode?: number;
  details?: Record<string, unknown>;
  requestId?: string;

  constructor(
    code: string,
    message: string,
    statusCode?: number,
    details?: Record<string, unknown>,
    requestId?: string
  ) {
    super(message);
    this.name = "ApiException";
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    this.requestId = requestId;
  }
}
