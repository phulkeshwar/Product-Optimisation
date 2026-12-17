import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

async function requestAi(path, { method = 'GET', body = null, timeoutMs = 25000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${env.aiServiceUrl}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const text = await res.text();
    let parsed;
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = { detail: text };
    }

    if (!res.ok) {
      throw new AppError(
        parsed.detail || `AI service returned HTTP ${res.status}`,
        res.status >= 400 && res.status < 500 ? res.status : 502
      );
    }
    return parsed;
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (err.name === 'AbortError') {
      throw new AppError('AI service request timed out.', 504);
    }
    throw new AppError(
      `AI Optimization & ML service unavailable at ${env.aiServiceUrl}. Ensure FastAPI service is running. (${err.message})`,
      503
    );
  } finally {
    clearTimeout(timer);
  }
}

export const aiClient = {
  health: () => requestAi('/health', { timeoutMs: 3000 }),
  getModelInfo: () => requestAi('/model-info', { timeoutMs: 5000 }),
  predict: (payload) => requestAi('/predict', { method: 'POST', body: payload }),
  predictBatch: (items) =>
    requestAi('/predict/batch', { method: 'POST', body: { items } }),
  runBaseline: (payload) => requestAi('/baseline', { method: 'POST', body: payload }),
  runOptimize: (payload) => requestAi('/optimize', { method: 'POST', body: payload }),
  runSimulate: (payload) => requestAi('/simulate', { method: 'POST', body: payload }),
};
