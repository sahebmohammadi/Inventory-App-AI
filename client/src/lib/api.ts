import axios from "axios";

/**
 * Cookies + CSRF + the 401 -> refresh -> retry -> redirect chain live here once Task 1a
 * lands. Feature code should never deal with tokens directly (client/CLAUDE.md).
 */
export const api = axios.create({
  baseURL: `${import.meta.env.VITE_APP_URL}/api`,
  withCredentials: true,
});
