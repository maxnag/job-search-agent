import { HttpStatus, Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

import { RequestErrorCodeEnum } from '../enums/request-error-code.enum.js';
import { isForeignRequest } from '../helpers/foreign-request.helper.js';

/**
 * Middleware that refuses the requests of other sites, before their body is read — for every path, Bull Board included
 *
 * @param {string} appHost Address the API listens on
 *
 * @returns {(request: Request, response: Response, next: NextFunction) => void}
 */
export function rejectForeignRequests(appHost: string): (request: Request, response: Response, next: NextFunction) => void {
  const logger = new Logger('ForeignRequestMiddleware');

  return (request, response, next) => {
    if (!isForeignRequest(request, appHost)) {
      next();

      return;
    }

    logger.warn({ message: 'Request of another site refused', http_request_method: request.method });
    response
      .status(HttpStatus.FORBIDDEN)
      .json({ code: RequestErrorCodeEnum.REQUEST_FORBIDDEN, message: 'The request came from another site' });
  };
}
