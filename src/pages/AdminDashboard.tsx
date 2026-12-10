import { useState, type FormEvent } from 'react';
import { supabase } from '@/lib/supabase';
import {
  useClients,
  useSocialLinks,
  useStudioMetrics,
  useStudioReels,
  useAchievementVideos,
  useStudioProfile,
} from '@/lib/data';

type Tab = 'profile' | 'clients' | 'social' | 'metrics' | 'reels' | 'achievements';

const TABS: { id: Tab; label: string }[] = [
  { id: 'profile', label: 'Studio Profile' },
  { id: 'clients', label: 'Clients & Journeys' },
  { id: 'social', label: 'Social Links' },
  { id: 'metrics', label: 'Metrics' },
  { id: 'reels', label: 'Studio Reels' },
  { id: 'achievements', label: 'Achievement Videos' },
];

function Field({
  label,
  value,
  onChange,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
}) {
  return (
    <label className="block">
      <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/70 mb-1">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full bg-black/40 border border-gold/25 px-3 py-2 text-sm text-cream focus:border-gold/70 focus:outline-none"
      />
    </label>
  );
}

function UploadField({
  label,
  url,
  onChange,
}: {
  label: string;
  url: string;
  onChange: (v: string) => void;
}) {
  const [uploading, setUploading] = useState(false);

  const upload = async (file: File) => {
    setUploading(true);
    const ext = file.name.split('.').pop() ?? 'bin';
    const path = `uploads/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await supabase.storage.from('media').upload(path, file, { upsert: true });
    if (!error) {
      const { data } = supabase.storage.from('media').getPublicUrl(path);
      onChange(data.publicUrl);
    } else {
      alert(`Upload failed: ${error.message}. Create a public bucket named "media" in Supabase Storage first.`);
    }
    setUploading(false);
  };

  return (
    <label className="block">
      <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/70 mb-1">{label}</span>
      <div className="flex gap-2">
        <input
          type="text"
          value={url}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Paste a URL or upload a file"
          className="flex-1 bg-black/40 border border-gold/25 px-3 py-2 text-sm text-cream focus:border-gold/70 focus:outline-none"
        />
        <span className={`btn-ghost !px-3 !py-2 !text-xs ${uploading ? 'opacity-50' : ''}`}>
          {uploading ? 'Uploading…' : 'Upload'}
        </span>
        <input
          type="file"
          className="hidden"
          accept="image/*,video/*"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload(f);
          }}
        />
      </div>
      {url && (
        <a href={url} target="_blank" rel="noreferrer" className="text-[10px] text-gold/60 underline mt-1 inline-block">
          View current file
        </a>
      )}
    </label>
  );
}

export function AdminDashboard({ onExit }: { onExit: () => void }) {
  const [tab, setTab] = useState<Tab>('profile');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const { data: profileRows } = useStudioProfile();
  const { data: clients } = useClients();
  const { data: socials } = useSocialLinks();
  const { data: metrics } = useStudioMetrics();
  const { data: reels } = useStudioReels();
  const { data: achievements } = useAchievementVideos();

  const [profileDraft, setProfileDraft] = useState<Record<string, string>>({});
  const [clientDraft, setClientDraft] = useState<Record<string, string>>({});
  const [newClient, setNewClient] = useState({ name: '', slug: '', onboarding: '' });
  const profile = profileRows?.[0];
  const [socialDraft, setSocialDraft] = useState<Record<string, string>>({});
  const [newReel, setNewReel] = useState({ title: '', description: '', video_url: '', thumbnail_url: '' });
  const [newVideo, setNewVideo] = useState({ title: '', platform: '', video_url: '', thumbnail_url: '', views: 0 });

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const updates: Record<string, string | null> = {};
    for (const [k, v] of Object.entries(profileDraft)) {
      updates[k] = v === '' ? null : v;
    }
    const { error } = await supabase.from('studio_profile').update(updates).eq('id', 1);
    setSaving(false);
    flash(error ? `Save failed: ${error.message}` : 'Studio profile saved.');
    setProfileDraft({});
  };

  const saveSettings = async (key: string, value: string) => {
    const { error } = await supabase
      .from('site_settings')
      .upsert({ key, value, updated_at: new Date().toISOString() });
    flash(error ? `Save failed: ${error.message}` : 'Contact details saved.');
  };

  const saveClientJourney = async (clientId: string) => {
    const d = clientDraft[clientId];
    if (!d) return;
    const payload = JSON.parse(d) as {
      onboarding_date?: string;
      first_project_video_url?: string;
      video_thumbnail_url?: string;
      social_stats?: Record<string, string | number>;
      timelines?: { title: string; milestone_date: string; description?: string }[];
    };
    const { error: e1 } = await supabase
      .from('client_profiles')
      .upsert({
        client_id: clientId,
        onboarding_date: payload.onboarding_date || null,
        first_project_video_url: payload.first_project_video_url || null,
        video_thumbnail_url: payload.video_thumbnail_url || null,
        social_stats: payload.social_stats ?? {},
        social_stats_updated_at: new Date().toISOString(),
      });
    let e2 = null;
    if (payload.timelines?.length) {
      const { error } = await supabase.from('project_timelines').insert(
        payload.timelines.map((t, i) => ({
          client_id: clientId,
          title: t.title,
          milestone_date: t.milestone_date || null,
          description: t.description ?? null,
          display_order: i,
        })),
      );
      e2 = error;
    }
    const err = e1 || e2;
    flash(err ? `Save failed: ${err.message}` : 'Client journey saved.');
    setClientDraft((c) => ({ ...c, [clientId]: '' }));
  };

  const addClient = async (e: FormEvent) => {
    e.preventDefault();
    const slug = newClient.slug || newClient.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const { data: inserted, error } = await supabase
      .from('clients')
      .insert({ name: newClient.name, slug, display_order: clients.length + 1 })
      .select('id')
      .single();
    if (!error && inserted && newClient.onboarding) {
      await supabase.from('client_profiles').insert({
        client_id: inserted.id,
        onboarding_date: newClient.onboarding,
      });
    }
    flash(error ? `Add failed: ${error.message}` : 'Client added.');
    setNewClient({ name: '', slug: '', onboarding: '' });
  };

  return (
    <div className="min-h-screen bg-[#0a0203] text-cream">
      <header className="flex items-center justify-between px-6 py-4 border-b border-gold/20 bg-black/50">
        <div>
          <p className="text-[10px] uppercase tracking-[0.35em] text-gold/70">Admin</p>
          <h1 className="font-display text-2xl text-gold">SALASAR STUDIO Manager</h1>
        </div>
        <div className="flex items-center gap-3">
          {notice && <p className="text-xs text-gold bg-gold/10 border border-gold/30 px-3 py-1.5">{notice}</p>}
          <button onClick={onExit} className="btn-ghost !py-2 !px-4 !text-xs">
            Back to portfolio
          </button>
        </div>
      </header>

      <nav className="flex gap-1 px-6 pt-4 overflow-x-auto no-scrollbar" aria-label="Admin sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-xs uppercase tracking-widest whitespace-nowrap border-b-2 transition-colors ${
              tab === t.id ? 'border-gold text-gold' : 'border-transparent text-cream/60 hover:text-cream'
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <main className="max-w-4xl mx-auto p-6 space-y-6">
        {tab === 'profile' && (
          <>
            <form onSubmit={saveProfile} className="panel p-6 space-y-4">
              <h2 className="font-display text-xl text-gold mb-2">Studio identity</h2>
              {profile &&
                (
                  [
                    'tagline',
                    'intro',
                    'philosophy',
                    'founder_name',
                    'experience',
                    'established',
                    'reach',
                  ] as const
                ).map((key) => (
                  <Field
                    key={key}
                    label={key === 'founder_name' ? 'Founder name' : key.charAt(0).toUpperCase() + key.slice(1)}
                    value={profileDraft[key] ?? profile[key]}
                    onChange={(v) => setProfileDraft((d) => ({ ...d, [key]: v }))}
                  />
                ))}
              {profile && (
                <UploadField
                  label="Founder photograph"
                  url={profileDraft['founder_photo_url'] ?? profile.founder_photo_url ?? ''}
                  onChange={(v) => setProfileDraft((d) => ({ ...d, founder_photo_url: v }))}
                />
              )}
              {profile && (
                <UploadField
                  label="Official studio logo"
                  url={profileDraft['logo_url'] ?? profile.logo_url ?? ''}
                  onChange={(v) => setProfileDraft((d) => ({ ...d, logo_url: v }))}
                />
              )}
              <button type="submit" disabled={saving} className="btn-gold">
                {saving ? 'Saving…' : 'Save profile'}
              </button>
            </form>

            <section className="panel p-6 space-y-4">
              <h2 className="font-display text-xl text-gold">Contact details</h2>
              <ContactSetting label="Contact name" settingKey="contact_name" onSave={saveSettings} />
              <ContactSetting label="Phone number" settingKey="contact_phone" onSave={saveSettings} />
              <ContactSetting label="Email address" settingKey="contact_email" onSave={saveSettings} />
            </section>
          </>
        )}

        {tab === 'clients' && (
          <>
            <section className="panel p-6">
              <h2 className="font-display text-xl text-gold mb-4">Add a client</h2>
              <form onSubmit={addClient} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Field label="Client name" value={newClient.name} onChange={(v) => setNewClient((c) => ({ ...c, name: v }))} />
                <Field label="Onboarding date" type="date" value={newClient.onboarding} onChange={(v) => setNewClient((c) => ({ ...c, onboarding: v }))} />
                <div className="flex items-end">
                  <button type="submit" className="btn-gold w-full justify-center">Add client</button>
                </div>
              </form>
            </section>

            {clients.map((c) => (
              <section key={c.id} className="panel p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg text-gold">{c.name}</h3>
                  <span className="text-[10px] uppercase tracking-widest text-cream/40">{c.slug}</span>
                </div>
                <UploadField
                  label="Client logo"
                  url={clientDraft[`${c.id}:logo`] ?? c.logo_url ?? ''}
                  onChange={async (v) => {
                    setClientDraft((d) => ({ ...d, [`${c.id}:logo`]: v }));
                    await supabase.from('clients').update({ logo_url: v || null }).eq('id', c.id);
                    flash('Logo updated.');
                  }}
                />
                <Field
                  label="Journey JSON (onboarding, video, social stats, timelines)"
                  value={clientDraft[c.id] ?? ''}
                  onChange={(v) => setClientDraft((d) => ({ ...d, [c.id]: v }))}
                />
                <p className="text-[10px] text-cream/45 leading-relaxed">
                  Example:{' '}
                  {'{"onboarding_date":"2026-08-01","first_project_video_url":"https://…","video_thumbnail_url":"https://…","social_stats":{"Instagram followers":1200},"timelines":[{"title":"Brand shoot","milestone_date":"2026-08-10"}]}'}
                </p>
                <button onClick={() => saveClientJourney(c.id)} className="btn-gold !py-2 !px-4 !text-xs">
                  Save journey
                </button>
              </section>
            ))}
          </>
        )}

        {tab === 'social' && (
          <section className="panel p-6 space-y-4">
            <h2 className="font-display text-xl text-gold">Social media URLs</h2>
            {socials.map((s) => (
              <div key={s.platform} className="flex gap-3 items-end">
                <div className="flex-1">
                  <Field
                    label={s.label}
                    value={socialDraft[s.platform] ?? s.url ?? ''}
                    onChange={async (v) => {
                      setSocialDraft((d) => ({ ...d, [s.platform]: v }));
                      await supabase.from('social_links').update({ url: v || null }).eq('platform', s.platform);
                    }}
                  />
                </div>
              </div>
            ))}
            <p className="text-xs text-cream/50">Changes save automatically as you type.</p>
          </section>
        )}

        {tab === 'metrics' && (
          <section className="panel p-6 space-y-4">
            <h2 className="font-display text-xl text-gold">Studio performance metrics</h2>
            <p className="text-xs text-cream/50">Only record real, verified studio figures.</p>
            {metrics.map((m) => (
              <div key={m.id} className="grid grid-cols-3 gap-3 items-end">
                <span className="text-sm text-cream/80">{m.label}</span>
                <Field
                  label="Value"
                  value={m.value}
                  onChange={async (v) => {
                    await supabase.from('studio_metrics').update({ value: v }).eq('id', m.id);
                  }}
                />
              </div>
            ))}
            <NewMetricRow onAdded={(msg) => flash(msg)} />
          </section>
        )}

        {tab === 'reels' && (
          <section className="panel p-6 space-y-4">
            <h2 className="font-display text-xl text-gold">Behind-the-scenes reels</h2>
            {reels.map((r) => (
              <ReelEditor key={r.id} reel={r} onSaved={(msg) => flash(msg)} />
            ))}
            <div className="border-t border-gold/20 pt-4 space-y-3">
              <h3 className="text-sm uppercase tracking-widest text-gold/80">Add reel</h3>
              <Field label="Title" value={newReel.title} onChange={(v) => setNewReel((r) => ({ ...r, title: v }))} />
              <Field label="Description" value={newReel.description} onChange={(v) => setNewReel((r) => ({ ...r, description: v }))} />
              <UploadField label="Video URL" url={newReel.video_url} onChange={(v) => setNewReel((r) => ({ ...r, video_url: v }))} />
              <UploadField label="Thumbnail" url={newReel.thumbnail_url} onChange={(v) => setNewReel((r) => ({ ...r, thumbnail_url: v }))} />
              <button
                onClick={async () => {
                  if (!newReel.title) return flash('Title is required.');
                  const { error } = await supabase.from('studio_reels').insert({
                    ...newReel,
                    display_order: reels.length + 1,
                  });
                  flash(error ? `Add failed: ${error.message}` : 'Reel added.');
                  setNewReel({ title: '', description: '', video_url: '', thumbnail_url: '' });
                }}
                className="btn-gold"
              >
                Add reel
              </button>
            </div>
          </section>
        )}

        {tab === 'achievements' && (
          <section className="panel p-6 space-y-4">
            <h2 className="font-display text-xl text-gold">Achievement videos</h2>
            <p className="text-xs text-cream/50">
              The portfolio displays the three highest-viewed published videos automatically.
            </p>
            {achievements.map((v) => (
              <AchievementEditor key={v.id} video={v} onSaved={(msg) => flash(msg)} />
            ))}
            <div className="border-t border-gold/20 pt-4 space-y-3">
              <h3 className="text-sm uppercase tracking-widest text-gold/80">Add video</h3>
              <Field label="Title" value={newVideo.title} onChange={(n) => setNewVideo((x) => ({ ...x, title: n }))} />
              <Field label="Platform (e.g. Instagram)" value={newVideo.platform} onChange={(p) => setNewVideo((x) => ({ ...x, platform: p }))} />
              <Field
                label="Total views"
                type="number"
                value={String(newVideo.views)}
                onChange={(n) => setNewVideo((x) => ({ ...x, views: parseInt(n, 10) || 0 }))}
              />
              <UploadField label="Video URL" url={newVideo.video_url} onChange={(v) => setNewVideo((x) => ({ ...x, video_url: v }))} />
              <UploadField label="Thumbnail" url={newVideo.thumbnail_url} onChange={(v) => setNewVideo((x) => ({ ...x, thumbnail_url: v }))} />
              <button
                onClick={async () => {
                  if (!newVideo.title) return flash('Title is required.');
                  const { error } = await supabase
                    .from('achievement_videos')
                    .insert({ ...newVideo, total_views: newVideo.views });
                  flash(error ? `Add failed: ${error.message}` : 'Video added.');
                  setNewVideo({ title: '', platform: '', video_url: '', thumbnail_url: '', views: 0 });
                }}
                className="btn-gold"
              >
                Add video
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

function ContactSetting({
  label,
  settingKey,
  onSave,
}: {
  label: string;
  settingKey: string;
  onSave: (key: string, value: string) => Promise<void>;
}) {
  const [value, setValue] = useState('');
  const [loaded, setLoaded] = useState(false);
  useState(() => {
    supabase.from('site_settings').select('value').eq('key', settingKey).maybeSingle().then(({ data }) => {
      setValue(data?.value ?? '');
      setLoaded(true);
    });
  });
  if (!loaded) return null;
  return (
    <div className="flex gap-3 items-end">
      <div className="flex-1">
        <Field label={label} value={value} onChange={setValue} />
      </div>
      <button onClick={() => onSave(settingKey, value)} className="btn-gold !py-2 !px-4 !text-xs">
        Save
      </button>
    </div>
  );
}

function NewMetricRow({ onAdded }: { onAdded: (msg: string) => void }) {
  const [label, setLabel] = useState('');
  const [value, setValue] = useState('');
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end border-t border-gold/20 pt-4">
      <Field label="New metric label" value={label} onChange={setLabel} />
      <Field label="New metric value" value={value} onChange={setValue} />
      <button
        onClick={async () => {
          if (!label || !value) return onAdded('Label and value are required.');
          const { error } = await supabase.from('studio_metrics').insert({ label, value });
          onAdded(error ? `Add failed: ${error.message}` : 'Metric added.');
          setLabel('');
          setValue('');
        }}
        className="btn-gold justify-center"
      >
        Add metric
      </button>
    </div>
  );
}

function ReelEditor({ reel, onSaved }: { reel: { id: string; title: string; description: string | null; thumbnail_url: string | null; video_url: string | null }; onSaved: (m: string) => void }) {
  const [title, setTitle] = useState(reel.title);
  const [desc, setDesc] = useState(reel.description ?? '');
  const [video, setVideo] = useState(reel.video_url ?? '');
  const [thumb, setThumb] = useState(reel.thumbnail_url ?? '');
  return (
    <div className="border border-gold/20 p-4 space-y-3">
      <Field label="Title" value={title} onChange={setTitle} />
      <Field label="Description" value={desc} onChange={setDesc} />
      <UploadField label="Video URL" url={video} onChange={setVideo} />
      <UploadField label="Thumbnail" url={thumb} onChange={setThumb} />
      <button
        onClick={async () => {
          const { error } = await supabase
            .from('studio_reels')
            .update({ title, description: desc, video_url: video || null, thumbnail_url: thumb || null })
            .eq('id', reel.id);
          onSaved(error ? `Save failed: ${error.message}` : 'Reel saved.');
        }}
        className="btn-gold !py-2 !px-4 !text-xs"
      >
        Save reel
      </button>
    </div>
  );
}

function AchievementEditor({
  video,
  onSaved,
}: {
  video: { id: string; title: string; platform: string | null; total_views: number; thumbnail_url: string | null; video_url: string | null; is_published: boolean };
  onSaved: (m: string) => void;
}) {
  const [title, setTitle] = useState(video.title);
  const [platform, setPlatform] = useState(video.platform ?? '');
  const [views, setViews] = useState(String(video.total_views));
  const [thumb, setThumb] = useState(video.thumbnail_url ?? '');
  const [vid, setVid] = useState(video.video_url ?? '');
  const [published, setPublished] = useState(video.is_published);
  return (
    <div className="border border-gold/20 p-4 space-y-3">
      <Field label="Title" value={title} onChange={setTitle} />
      <Field label="Platform" value={platform} onChange={setPlatform} />
      <Field label="Total views" type="number" value={views} onChange={setViews} />
      <UploadField label="Thumbnail" url={thumb} onChange={setThumb} />
      <UploadField label="Video URL" url={vid} onChange={setVid} />
      <label className="flex items-center gap-2 text-sm text-cream/75">
        <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} className="accent-[#F5C52E]" />
        Published (visible in portfolio)
      </label>
      <button
        onClick={async () => {
          const { error } = await supabase
            .from('achievement_videos')
            .update({
              title,
              platform: platform || null,
              total_views: parseInt(views, 10) || 0,
              thumbnail_url: thumb || null,
              video_url: vid || null,
              is_published: published,
            })
            .eq('id', video.id);
          onSaved(error ? `Save failed: ${error.message}` : 'Video saved.');
        }}
        className="btn-gold !py-2 !px-4 !text-xs"
      >
        Save video
      </button>
    </div>
  );
}
