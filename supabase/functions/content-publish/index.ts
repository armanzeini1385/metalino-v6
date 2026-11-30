// content-publish: انتشار سمت سرور محتوا در کانال‌های رسمی
// کلید/توکن‌ها فقط از Secrets همین تابع خوانده می‌شوند و در کد یا دیتابیس ذخیره نمی‌شوند.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const missing = names => names.filter(name => !Deno.env.get(name));

class SetupError extends Error {
  constructor(message, env) {
    super(message);
    this.env = env;
  }
}

async function publishLinkedIn(job) {
  const need = missing(['LINKEDIN_ACCESS_TOKEN', 'LINKEDIN_AUTHOR_URN']);
  if (need.length) {
    throw new SetupError(
      `انتشار لینکدین تنظیم نشده است: ${need.join('، ')} در Secrets تابع content-publish ثبت نشده است.`,
      need,
    );
  }
  const author = Deno.env.get('LINKEDIN_AUTHOR_URN');
  const response = await fetch('https://api.linkedin.com/rest/posts', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${Deno.env.get('LINKEDIN_ACCESS_TOKEN')}`,
      'Content-Type': 'application/json',
      'LinkedIn-Version': Deno.env.get('LINKEDIN_API_VERSION') || '202405',
      'X-Restli-Protocol-Version': '2.0.0',
    },
    body: JSON.stringify({
      author,
      commentary: job.body,
      visibility: 'PUBLIC',
      distribution: { feedDistribution: 'MAIN_FEED' },
      lifecycleState: 'PUBLISHED',
      isReshareDisabledByAuthor: false,
    }),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 300);
    throw new Error(`LinkedIn API ${response.status}: ${detail}`);
  }
  const urn = response.headers.get('x-restli-id');
  if (!urn) throw new Error('LinkedIn API responded without a post identifier');
  return `https://www.linkedin.com/feed/update/${urn}`;
}

async function youtubeAccessToken() {
  const need = missing(['YOUTUBE_CLIENT_ID', 'YOUTUBE_CLIENT_SECRET', 'YOUTUBE_OAUTH_REFRESH_TOKEN']);
  if (need.length) {
    throw new SetupError(
      `انتشار یوتیوب تنظیم نشده است: ${need.join('، ')} در Secrets تابع content-publish ثبت نشده است.`,
      need,
    );
  }
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: Deno.env.get('YOUTUBE_CLIENT_ID'),
      client_secret: Deno.env.get('YOUTUBE_CLIENT_SECRET'),
      refresh_token: Deno.env.get('YOUTUBE_OAUTH_REFRESH_TOKEN'),
      grant_type: 'refresh_token',
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) {
    throw new Error(`YouTube OAuth ${response.status}: ${data.error_description || data.error || 'token refresh failed'}`);
  }
  return data.access_token;
}

async function publishYouTube(job, service) {
  const token = await youtubeAccessToken();
  const { data: file, error } = await service.storage.from('content-media').download(job.media_path);
  if (error || !file) throw new Error(`ویدیوی بارگذاری‌شده در فضای خصوصی یافت نشد: ${error?.message || job.media_path}`);
  const boundary = 'metalino' + crypto.randomUUID().replace(/-/g, '');
  const metadata = JSON.stringify({
    snippet: { title: job.title, description: job.description, categoryId: Deno.env.get('YOUTUBE_CATEGORY_ID') || '22' },
    status: { privacyStatus: Deno.env.get('YOUTUBE_PRIVACY_STATUS') || 'private', selfDeclaredMadeForKids: false },
  });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const head = new TextEncoder().encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${file.type || 'video/mp4'}\r\n\r\n`,
  );
  const tail = new TextEncoder().encode(`\r\n--${boundary}--`);
  const body = new Uint8Array(head.length + bytes.length + tail.length);
  body.set(head, 0);
  body.set(bytes, head.length);
  body.set(tail, head.length + bytes.length);
  const response = await fetch(
    'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=multipart&part=snippet,status',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    },
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.id) {
    const detail = data.error?.message || JSON.stringify(data).slice(0, 300);
    throw new Error(`YouTube API ${response.status}: ${detail}`);
  }
  return `https://www.youtube.com/watch?v=${data.id}`;
}

async function publishAparat(job, service) {
  const need = missing(['APARAT_UPLOAD_URL', 'APARAT_TOKEN']);
  if (need.length) {
    throw new SetupError(
      `انتشار آپارات تنظیم نشده است: ${need.join('، ')} در Secrets تابع content-publish ثبت نشده است. اتصال رسمی آپارات نیازمند مجوز شریک است.`,
      need,
    );
  }
  const { data: file, error } = await service.storage.from('content-media').download(job.media_path);
  if (error || !file) throw new Error(`ویدیوی بارگذاری‌شده در فضای خصوصی یافت نشد: ${error?.message || job.media_path}`);
  const form = new FormData();
  form.append('title', job.title);
  form.append('description', job.description);
  form.append('file', file, job.media_path.split('/').pop() || 'video.mp4');
  const response = await fetch(Deno.env.get('APARAT_UPLOAD_URL'), {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('APARAT_TOKEN')}` },
    body: form,
  });
  const data = await response.json().catch(() => ({}));
  const url = data?.video?.videoURL || data?.video?.url || data?.url;
  if (!response.ok || !url) {
    const detail = data?.message || data?.error || JSON.stringify(data).slice(0, 300);
    throw new Error(`Aparat API ${response.status}: ${detail}`);
  }
  return url;
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method !== 'POST') return json({ ok: false, message: 'POST only' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const authorization = request.headers.get('Authorization') || '';
  if (!url || !serviceKey || !anonKey) return json({ ok: false, message: 'تابع سروری به تنظیمات Supabase دسترسی ندارد.' }, 500);
  if (!authorization.startsWith('Bearer ')) return json({ ok: false, message: 'ورود مدیر لازم است.' }, 401);

  const { job_id } = await request.json().catch(() => ({}));
  if (!job_id) return json({ ok: false, message: 'شناسهٔ کار ارسال نشد.' }, 400);

  const asUser = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } });
  const service = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: job, error: authorizeError } = await asUser.rpc('ls_content_job_authorize_071', { p_id: job_id });
  if (authorizeError || !job) {
    return json({ ok: false, message: authorizeError?.message || 'اجازهٔ انتشار این کار صادر نشد.' }, 403);
  }

  const fail = async message => {
    await service.rpc('ls_content_job_mark_071', { p_id: job_id, p_status: 'failed', p_url: null, p_error: message });
  };

  try {
    let externalUrl;
    if (job.channel === 'linkedin') externalUrl = await publishLinkedIn(job);
    else if (job.channel === 'youtube') externalUrl = await publishYouTube(job, service);
    else if (job.channel === 'aparat') externalUrl = await publishAparat(job, service);
    else return json({ ok: false, message: `کانال ${job.channel} توسط تابع سروری پشتیبانی نمی‌شود.` }, 400);
    const { data: marked, error: markError } = await service.rpc('ls_content_job_mark_071', {
      p_id: job_id, p_status: 'published', p_url: externalUrl, p_error: null,
    });
    if (markError || !marked) {
      return json({ ok: false, message: `محتوای بیرونی ایجاد شد ولی ثبت وضعیت ناموفق بود: ${markError?.message || 'ثبت نشد'}`, url: externalUrl }, 500);
    }
    return json({ ok: true, status: 'published', url: externalUrl });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await fail(message);
    if (error instanceof SetupError) {
      return json({ ok: false, setup_required: true, env: error.env, message, status: 'failed' });
    }
    return json({ ok: false, message, status: 'failed' });
  }
});
