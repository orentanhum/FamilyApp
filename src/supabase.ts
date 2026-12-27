import { createClient } from '@supabase/supabase-js';

const gateway = typeof window === 'undefined' ? 'https://familyapp-v2.orentanhum.workers.dev' : window.location.origin;
export const supabase = createClient(gateway, 'sb_publishable_RUlAs-mvvYJCrTLmSvMsKw_6NrbsOzg', {
  auth: { storageKey: 'sb-ldecymfuiyrsovorqhtj-auth-token' },
});
