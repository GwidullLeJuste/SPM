/// <reference types="jest" />
import Anthropic from '@anthropic-ai/sdk';
import { HttpsError } from 'firebase-functions/v2/https';
import { buildContent, extractWithClaude, mapAnthropicError, MODEL, type MessagesClient } from './claude';
import { isOwnUploadPath } from './index';
import type { RawExtraction } from './schema';

const sample: RawExtraction = {
  numeroBon: '123',
  bailleur: 'Erilia',
  residence: null,
  adresse: { rue: null, codePostal: null, ville: 'Nice' },
  lieuType: null,
  locataire: null,
  objet: 'Fuite',
  dateEmission: null,
  delaiJours: null,
  delaiTexte: null,
  dateEcheance: null,
  confidence: 0.8,
  warnings: [],
};

function mockClient(result: unknown, reject = false) {
  const parse = jest.fn(() => (reject ? Promise.reject(result) : Promise.resolve(result)));
  return { client: { messages: { parse } } as unknown as MessagesClient, parse };
}

describe('buildContent', () => {
  it('puts the PDF document before the text', () => {
    const c = buildContent({ data: 'AAA', mimeType: 'application/pdf', kind: 'bon' });
    expect(c[0]).toEqual({
      type: 'document',
      source: { type: 'base64', media_type: 'application/pdf', data: 'AAA' },
    });
    expect(c[1].type).toBe('text');
  });
  it('uses an image block for photos', () => {
    const c = buildContent({ data: 'BBB', mimeType: 'image/jpeg', kind: 'devis' });
    expect(c[0]).toEqual({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'BBB' } });
    expect((c[1] as { text: string }).text).toMatch(/devis/);
  });
});

describe('extractWithClaude', () => {
  it('sends the expected request and returns parsed_output', async () => {
    const { client, parse } = mockClient({ stop_reason: 'end_turn', parsed_output: sample });
    await expect(extractWithClaude(client, { data: 'X', mimeType: 'image/png', kind: 'bon' })).resolves.toBe(sample);
    const params = (parse.mock.calls[0] as unknown[])[0] as Record<string, any>;
    expect(params.model).toBe(MODEL);
    expect(params.max_tokens).toBe(16000);
    expect(params.output_config.effort).toBe('low');
    expect(params.output_config.format).toBeDefined();
    expect(params).not.toHaveProperty('thinking');
    expect(params).not.toHaveProperty('temperature');
  });

  it('throws internal on refusal', async () => {
    const { client } = mockClient({ stop_reason: 'refusal', parsed_output: null });
    await expect(extractWithClaude(client, { data: 'X', mimeType: 'image/png', kind: 'bon' })).rejects.toMatchObject({
      code: 'internal',
    });
  });

  it('throws internal when parsed_output is null', async () => {
    const { client } = mockClient({ stop_reason: 'end_turn', parsed_output: null });
    await expect(extractWithClaude(client, { data: 'X', mimeType: 'image/png', kind: 'bon' })).rejects.toMatchObject({
      code: 'internal',
    });
  });

  it('maps SDK errors', async () => {
    const rate = new Anthropic.RateLimitError(429, undefined, 'rate', new Headers());
    const { client } = mockClient(rate, true);
    await expect(extractWithClaude(client, { data: 'X', mimeType: 'image/png', kind: 'bon' })).rejects.toMatchObject({
      code: 'resource-exhausted',
    });
  });
});

describe('mapAnthropicError', () => {
  it('maps generic API errors to unavailable', () => {
    const err = new Anthropic.InternalServerError(500, undefined, 'boom', new Headers());
    expect(mapAnthropicError(err).code).toBe('unavailable');
    expect(mapAnthropicError(new Anthropic.APIConnectionError({ message: 'down' })).code).toBe('unavailable');
  });
  it('passes HttpsError through and wraps unknown errors', () => {
    const h = new HttpsError('not-found', 'x');
    expect(mapAnthropicError(h)).toBe(h);
    expect(mapAnthropicError(new Error('x')).code).toBe('internal');
  });
});

describe('isOwnUploadPath', () => {
  it('accepts own uploads only', () => {
    expect(isOwnUploadPath('uploads/u1/123-bon.pdf', 'u1')).toBe(true);
    expect(isOwnUploadPath('uploads/u2/123-bon.pdf', 'u1')).toBe(false);
    expect(isOwnUploadPath('uploads/u1/', 'u1')).toBe(false);
    expect(isOwnUploadPath('uploads/u1/../u2/x.pdf', 'u1')).toBe(false);
    expect(isOwnUploadPath('sources/u1/x.pdf', 'u1')).toBe(false);
  });
});
