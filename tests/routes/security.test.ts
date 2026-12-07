import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../../app.ts';

describe('Глобальні middleware безпеки', () => {
  it('helmet ставить заголовки на маршрутах API', async () => {
    const response = await request(app).get('/announcements');

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['content-security-policy']).toBeDefined();
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('helmet ставить заголовки і на документації /api-docs', async () => {
    const response = await request(app).get('/api-docs/');

    expect(response.status).toBe(200);
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['content-security-policy']).toBeDefined();
  });

  it('CORS пропускає дозволений origin', async () => {
    const response = await request(app)
      .get('/announcements')
      .set('Origin', 'http://localhost:5173');

    expect(response.status).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('CORS відхиляє чужий origin з 403 — і для API, і для документації', async () => {
    const api = await request(app).get('/announcements').set('Origin', 'https://evil.com');
    const docs = await request(app).get('/api-docs/').set('Origin', 'https://evil.com');

    expect(api.status).toBe(403);
    expect(api.body.message).toBe('Not allowed by CORS');
    expect(docs.status).toBe(403);
  });
});
