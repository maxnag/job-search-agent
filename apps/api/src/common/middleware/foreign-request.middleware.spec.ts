import { type IncomingMessage, type OutgoingHttpHeaders, type Server, request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';

import { Body, Controller, Get, type INestApplication, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { rejectForeignRequests } from './foreign-request.middleware.js';

/**
 * A route that reads and a route that writes
 */
@Controller('records')
class RecordsController {
  /**
   * @returns {string}
   */
  @Get()
  read(): string {
    return 'read';
  }

  /**
   * @param {unknown} body
   *
   * @returns {unknown}
   */
  @Post()
  write(@Body() body: unknown): unknown {
    return body;
  }
}

describe('rejectForeignRequests', () => {
  let app: INestApplication<Server>;
  let port: number;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({ controllers: [RecordsController] }).compile();

    app = moduleFixture.createNestApplication({ logger: false });
    app.use(rejectForeignRequests('127.0.0.1'));
    await app.listen(0, '127.0.0.1');
    port = (app.getHttpServer().address() as AddressInfo).port;
  });

  afterAll(async () => {
    await app.close();
  });

  /**
   * Status of the answer to a request with the given headers — `fetch` would not let the test choose `Host`
   *
   * @param {string} method
   * @param {OutgoingHttpHeaders} [headers]
   *
   * @returns {Promise<number | undefined>}
   */
  async function statusOf(method: string, headers: OutgoingHttpHeaders = {}): Promise<number | undefined> {
    const { promise, resolve, reject } = Promise.withResolvers<IncomingMessage>();
    const request = httpRequest({ host: '127.0.0.1', port, path: '/records', method, headers }, resolve);

    request.on('error', reject);
    request.end(method === 'POST' ? 'name=x' : undefined);

    const response = await promise;

    response.resume();

    return response.statusCode;
  }

  it('lets the web server and the tools through: they send no origin', async () => {
    await expect(statusOf('GET')).resolves.toBe(200);
    await expect(statusOf('POST')).resolves.toBe(201);
    await expect(statusOf('GET', { host: `localhost:${port}` })).resolves.toBe(200);
  });

  it('lets a page of the API itself write — Bull Board', async () => {
    await expect(statusOf('POST', { origin: `http://127.0.0.1:${port}` })).resolves.toBe(201);
  });

  it.each(['https://site.example', 'null', 'http://127.0.0.1:1'])('refuses a form sent from %s', async origin => {
    await expect(statusOf('POST', { origin, 'content-type': 'application/x-www-form-urlencoded' })).resolves.toBe(403);
  });

  it.each(['GET', 'POST'])('refuses %s to a name of another site that points here', async method => {
    await expect(statusOf(method, { host: `site.example:${port}` })).resolves.toBe(403);
    await expect(statusOf(method, { host: '127.0.0.1.site.example' })).resolves.toBe(403);
  });
});
