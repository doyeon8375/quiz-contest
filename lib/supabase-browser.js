'use client';
import { createBrowserClient } from '@supabase/ssr';
import { SUPABASE_URL, SUPABASE_KEY } from './config';

export function createBrowser() {
  return createBrowserClient(SUPABASE_URL, SUPABASE_KEY);
}
