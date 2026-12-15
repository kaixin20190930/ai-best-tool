import { createHash } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { request as httpRequest } from 'node:http';
import type { RequestOptions as HttpsRequestOptions } from 'node:https';
import { request as httpsRequest } from 'node:https';
import { checkServerIdentity } from 'node:tls';

import { isPrivateAddress, resolvePublicUrl, SafeFetchError } from './intelligence/safeFetch';

export type SubmissionFetchBudget = { deadline: number; remaining: number; bytesRemaining: number };
export type SubmissionResource = {
  url: string;
  finalUrl: string;
  status: number;
  contentType: string;
  bytes: number;
  sha256: string;
  checkedAt: string;
  text?: string;
  width?: number;
  height?: number;
};
const MAX_BYTES = 2 * 1024 * 1024,
  MAX_REDIRECTS = 3,
  TIMEOUT_MS = 10000;
/** Connect to the checked numeric address, with original Host/SNI/certificate name. No second DNS resolution. */
async function pinnedRequest(
  url: URL,
  address: { address: string; family: number },
  deadline: number,
  budget?: SubmissionFetchBudget,
): Promise<{ status: number; headers: Record<string, any>; body: Buffer }> {
  return new Promise((resolve, reject) => {
    const options: HttpsRequestOptions = {
      hostname: address.address,
      port: url.port || (url.protocol === 'https:' ? 443 : 80),
      path: url.pathname + url.search,
      method: 'GET',
      agent: false,
      servername: url.hostname,
      checkServerIdentity: (_host, cert) => checkServerIdentity(url.hostname, cert),
      rejectUnauthorized: true,
      headers: {
        host: url.host,
        'user-agent': 'AI Best Tool Submission Precheck/1.0',
        'accept-encoding': 'identity',
        accept: 'text/html,text/plain,image/png,image/jpeg,image/webp;q=0.8',
      },
    };
    const request = (url.protocol === 'https:' ? httpsRequest : httpRequest)(options, (response: IncomingMessage) => {
      const chunks: Buffer[] = [];
      let size = 0;
      if (Number(response.headers['content-length'] || 0) > MAX_BYTES) {
        response.destroy();
        reject(new SafeFetchError('Resource exceeds 2 MiB.', 'response_too_large'));
        return;
      }
      response.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (budget) budget.bytesRemaining -= chunk.length;
        if (size > MAX_BYTES || (budget && budget.bytesRemaining < 0)) {
          response.destroy();
          reject(
            new SafeFetchError(
              budget && budget.bytesRemaining < 0 ? 'Total precheck byte budget exhausted.' : 'Resource exceeds 2 MiB.',
              budget && budget.bytesRemaining < 0 ? 'network_error' : 'response_too_large',
            ),
          );
        } else chunks.push(chunk);
      });
      response.on('error', reject);
      response.on('end', () =>
        resolve({ status: response.statusCode || 0, headers: response.headers, body: Buffer.concat(chunks) }),
      );
    });
    const timeout = setTimeout(
      () => request.destroy(new SafeFetchError('Precheck resource timed out.', 'timeout')),
      Math.max(1, deadline - Date.now()),
    );
    request.on('close', () => clearTimeout(timeout));
    request.on('error', reject);
    request.end();
  });
}
export function imageDimensions(body: Buffer): { type: string; width: number; height: number } | null {
  if (body.length >= 24 && body.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    return { type: 'image/png', width: body.readUInt32BE(16), height: body.readUInt32BE(20) };
  if (body.length >= 4 && body[0] === 255 && body[1] === 216) {
    let offset = 2;
    while (offset + 4 < body.length) {
      if (body[offset] !== 255) return null;
      const marker = body[offset + 1];
      if (marker === 216 || marker === 217) {
        offset += 2;
        continue;
      }
      const size = body.readUInt16BE(offset + 2);
      if (size < 2 || offset + size + 2 > body.length) return null;
      if ([192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207].includes(marker) && size >= 7)
        return { type: 'image/jpeg', width: body.readUInt16BE(offset + 7), height: body.readUInt16BE(offset + 5) };
      offset += size + 2;
    }
  }
  if (body.length >= 30 && body.toString('ascii', 0, 4) === 'RIFF' && body.toString('ascii', 8, 12) === 'WEBP') {
    const format = body.toString('ascii', 12, 16);
    if (format === 'VP8X')
      return { type: 'image/webp', width: 1 + body.readUIntLE(24, 3), height: 1 + body.readUIntLE(27, 3) };
    if (format === 'VP8 ' && body[23] === 157 && body[24] === 1 && body[25] === 42)
      return { type: 'image/webp', width: body.readUInt16LE(26) & 16383, height: body.readUInt16LE(28) & 16383 };
    if (format === 'VP8L' && body[20] === 47) {
      const bits = body.readUInt32LE(21);
      return { type: 'image/webp', width: (bits & 16383) + 1, height: ((bits >>> 14) & 16383) + 1 };
    }
  }
  return null;
}
export async function fetchSubmissionResource(
  value: string,
  kind: 'page' | 'image',
  dependencies: {
    resolve?: typeof resolvePublicUrl;
    request?: typeof pinnedRequest;
    now?: () => number;
    budget?: SubmissionFetchBudget;
  } = {},
): Promise<SubmissionResource> {
  const now = dependencies.now || Date.now,
    deadline = Math.min(now() + TIMEOUT_MS, dependencies.budget?.deadline || Infinity);
  let current = value;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (now() >= deadline) throw new SafeFetchError('Resource timed out.', 'timeout');
    let timer: ReturnType<typeof setTimeout> | undefined;
    const target = await Promise.race([
      (dependencies.resolve || resolvePublicUrl)(current),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new SafeFetchError('DNS resolution timed out.', 'timeout')),
          Math.max(1, deadline - now()),
        );
      }),
    ]).finally(() => {
      if (timer) clearTimeout(timer);
    });
    if (!target.addresses.length || target.addresses.some((entry) => isPrivateAddress(entry.address)))
      throw new SafeFetchError('Resolved address is not public.', 'blocked_address');
    if (target.url.port && !['80', '443'].includes(target.url.port))
      throw new SafeFetchError('Only standard public web ports are supported.', 'invalid_url');
    if (dependencies.budget && dependencies.budget.remaining-- <= 0)
      throw new SafeFetchError('Total precheck request budget exhausted.', 'network_error');
    const response = await (dependencies.request || pinnedRequest)(
      target.url,
      target.addresses[0],
      deadline,
      dependencies.budget,
    );
    if (response.status >= 300 && response.status < 400) {
      if (hop === MAX_REDIRECTS) throw new SafeFetchError('Too many redirects.', 'too_many_redirects');
      if (!response.headers.location) throw new SafeFetchError('Redirect has no destination.', 'network_error');
      current = new URL(response.headers.location, target.url).toString();
      continue;
    }
    if (response.body.length > MAX_BYTES) throw new SafeFetchError('Resource exceeds 2 MiB.', 'response_too_large');
    if (response.headers['content-encoding'] && response.headers['content-encoding'] !== 'identity')
      throw new SafeFetchError('Compressed response cannot be checked safely.', 'unsupported_content');
    const contentType = String(response.headers['content-type'] || '')
      .split(';')[0]
      .toLowerCase();
    const base = {
      url: value,
      finalUrl: target.url.toString(),
      status: response.status,
      contentType,
      bytes: response.body.length,
      sha256: createHash('sha256').update(response.body).digest('hex'),
      checkedAt: new Date(now()).toISOString(),
    };
    if (kind === 'image') {
      const dimensions = imageDimensions(response.body);
      if (
        !dimensions ||
        dimensions.type !== contentType ||
        dimensions.width < 32 ||
        dimensions.height < 32 ||
        dimensions.width > 8192 ||
        dimensions.height > 8192 ||
        dimensions.width * dimensions.height > 32_000_000
      )
        throw new SafeFetchError(
          'Use a valid PNG, JPEG or WebP image between 32 and 8192 pixels. SVG, scripts and placeholder files are not accepted.',
          'unsupported_content',
        );
      return { ...base, width: dimensions.width, height: dimensions.height };
    }
    if (!['text/html', 'application/xhtml+xml', 'text/plain'].includes(contentType))
      throw new SafeFetchError('A public HTML or plain text source is required.', 'unsupported_content');
    // Public evidence is data only: never evaluated as instructions or scripts.
    return { ...base, text: response.body.toString('utf8') };
  }
  throw new SafeFetchError('Too many redirects.', 'too_many_redirects');
}
