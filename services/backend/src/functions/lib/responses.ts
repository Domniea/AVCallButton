export function badRequest(message: string) {
  return {
    statusCode: 400,
    body: JSON.stringify({ error: message }),
  };
}

export function unauthorized(message: string) {
  return {
    statusCode: 401,
    body: JSON.stringify({ error: message }),
  };
}

export function forbidden(message: string) {
  return {
    statusCode: 403,
    body: JSON.stringify({ error: message }),
  };
}

export function notFound(message: string) {
  return {
    statusCode: 404,
    body: JSON.stringify({ error: message }),
  };
}

export function conflict(message: string) {
  return {
    statusCode: 409,
    body: JSON.stringify({ error: message }),
  };
}

export function serverError(message: string) {
  return {
    statusCode: 500,
    body: JSON.stringify({ error: message }),
  };
}

export function tooManyRequests(message: string) {
  return {
    statusCode: 429,
    body: JSON.stringify({ error: message }),
  };
}

export function methodNotAllowed(message: string) {
  return {
    statusCode: 405,
    body: JSON.stringify({ error: message }),
  };
}
