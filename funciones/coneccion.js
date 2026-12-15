import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://ivadayqdruaitkniurbs.supabase.co';
const SUPABASE_KEY = 'sb_publishable_S1beS1AK23kwjWG-CCN2Xg_c82EU7Qv';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
