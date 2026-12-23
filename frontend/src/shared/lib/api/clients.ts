import axios, { type AxiosInstance } from "axios";
import { env } from "../../config/env";

interface CredentialPair {
  apiKey: string;
  apiSecret: string;
}

let activeCredentials: CredentialPair | null = null;
let sessionTokenProvider: (() => string | null) | null = null;

export function setCredentials(next: CredentialPair | null): void {
  activeCredentials = next ? { ...next } : null;
}

export function setSessionTokenProvider(
  provider: (() => string | null) | null,
): void {
  sessionTokenProvider = provider;
}

export const publicApi: AxiosInstance = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: 120000,
  headers: {
    "Content-Type": "application/json",
  },
});

export const credentialApi: AxiosInstance = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: 120000,
  headers: {
    "Content-Type": "application/json",
  },
});

credentialApi.interceptors.request.use((config) => {
  if (activeCredentials) {
    config.headers.set("X-API-Key", activeCredentials.apiKey);
    config.headers.set("X-API-Secret", activeCredentials.apiSecret);
  }
  return config;
});

export const authApi: AxiosInstance = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: 120000,
  headers: {
    "Content-Type": "application/json",
  },
});

authApi.interceptors.request.use((config) => {
  const token = sessionTokenProvider ? sessionTokenProvider() : null;
  if (token) {
    config.headers.set("Authorization", `Bearer ${token}`);
  }
  return config;
});
