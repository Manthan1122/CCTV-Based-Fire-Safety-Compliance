/**
 * Centralized backend API base URL helper.
 *
 * - Production (Vercel): set VITE_API_BASE_URL=https://<your-render-service>.onrender.com
 * - Local development: leave unset to use same-origin relative URLs (empty string fallback).
 */
export const API_BASE_URL = String(import.meta.env.VITE_API_BASE_URL ?? "")
  .trim()
  .replace(/\/+$/, "");

/**
 * Resolves a backend API path (e.g. "/api/cameras") against API_BASE_URL.
 * Leaves already-absolute http(s) URLs untouched.
 */
export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}
