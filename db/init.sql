-- PostgreSQL 16 baseline. All application authorization is enforced by server APIs.
-- No cloud auth schemas, managed roles, storage extensions or RLS policies required.
BEGIN;
CREATE TABLE IF NOT EXISTS profiles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text NOT NULL UNIQUE,
 username text NOT NULL UNIQUE, display_name text, avatar_url text, bio text,
 password_hash text, is_banned boolean NOT NULL DEFAULT false, role text NOT NULL DEFAULT 'user' CHECK (role IN ('user','editor','admin','super_admin')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS profiles_email_lower ON profiles (lower(email));
CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower ON profiles (lower(username));
CREATE TABLE IF NOT EXISTS news_categories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, slug text NOT NULL UNIQUE,
 description text, color text DEFAULT '#3b82f6', emoji text, faqs jsonb DEFAULT '[]',
 meta_title text, meta_description text, sort_order integer DEFAULT 0,
 created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS news (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text NOT NULL, slug text NOT NULL UNIQUE,
 excerpt text, content text, cover_image text, cover_alt text, og_image text,
 meta_title text, meta_description text, canonical_url text,
 author_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
 category_id uuid REFERENCES news_categories(id) ON DELETE SET NULL, sport_id uuid,
 status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
 is_news boolean NOT NULL DEFAULT false,
 is_featured boolean DEFAULT false, is_breaking boolean DEFAULT false, is_editor_pick boolean DEFAULT false,
 read_time_mins integer, views integer NOT NULL DEFAULT 0, likes integer NOT NULL DEFAULT 0,
 published_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS news_published_date ON news (published_at DESC) WHERE status = 'published';
CREATE INDEX IF NOT EXISTS news_category_published ON news (category_id, published_at DESC) WHERE status = 'published';
CREATE INDEX IF NOT EXISTS news_published_views ON news (views DESC) WHERE status = 'published';
CREATE INDEX IF NOT EXISTS news_author ON news(author_id);
CREATE TABLE IF NOT EXISTS category_players (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), category_id uuid NOT NULL REFERENCES news_categories(id) ON DELETE CASCADE,
 player_name text NOT NULL, player_image text, player_url text, sort_order integer DEFAULT 0, created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_category_players_category ON category_players(category_id);
CREATE TABLE IF NOT EXISTS custom_pages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text NOT NULL, slug text NOT NULL UNIQUE,
 page_title text, meta_title text, meta_description text, banner_image text, html_content text DEFAULT '',
 status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
 created_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS custom_pages_published ON custom_pages (slug) WHERE status = 'published';
CREATE TABLE IF NOT EXISTS comments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), content_id uuid NOT NULL, content_type text NOT NULL DEFAULT 'news',
 user_id uuid REFERENCES profiles(id) ON DELETE CASCADE,
 parent_id uuid REFERENCES comments(id) ON DELETE CASCADE, body text NOT NULL,
 is_hidden boolean NOT NULL DEFAULT false, is_pinned boolean DEFAULT false, likes integer NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS comments_content_date ON comments(content_id, content_type, created_at DESC) WHERE is_hidden = false;
CREATE INDEX IF NOT EXISTS comments_user ON comments(user_id);
CREATE INDEX IF NOT EXISTS comments_parent ON comments(parent_id);
CREATE TABLE IF NOT EXISTS reactions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), content_id uuid NOT NULL, content_type text NOT NULL DEFAULT 'news',
 user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 reaction text NOT NULL DEFAULT 'like', created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (content_id, user_id, content_type)
);
CREATE INDEX IF NOT EXISTS reactions_user ON reactions(user_id);
CREATE TABLE IF NOT EXISTS media (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, filename text, url text, public_url text,
 path text, bucket text DEFAULT 'media', mime_type text, size bigint, width integer, height integer,
 alt_text text, uploaded_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
 metadata jsonb DEFAULT '{}', created_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS merchandise (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz,
 name text NOT NULL, description text, sport text NOT NULL DEFAULT 'football', category text NOT NULL DEFAULT 'jerseys',
 brand text, athlete text, image_url text, price numeric(10,2) NOT NULL DEFAULT 0,
 currency text NOT NULL DEFAULT 'USD', featured boolean DEFAULT false, placements text[] DEFAULT '{}',
 display_order integer DEFAULT 0, is_active boolean DEFAULT true, affiliate_url text, tags text[] DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS merchandise_active_order ON merchandise(display_order, created_at DESC) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS merchandise_placements ON merchandise USING gin(placements);
CREATE TABLE IF NOT EXISTS site_scripts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, slug text NOT NULL UNIQUE,
 category text NOT NULL DEFAULT 'custom' CHECK (category IN ('analytics','ads','seo-meta','verification','structured-data','custom','tracking')),
 script_type text NOT NULL DEFAULT 'script-inline' CHECK (script_type IN ('script-src','script-inline','meta','link','json-ld','noscript','raw-html')),
 placement text NOT NULL DEFAULT 'head' CHECK (placement IN ('head','body-start','body-end')),
 content text NOT NULL DEFAULT '', src text, attributes jsonb DEFAULT '{}', pages text[] DEFAULT ARRAY['*']::text[],
 exclude_pages text[] DEFAULT '{}'::text[], loading_strategy text DEFAULT 'afterInteractive'
 CHECK (loading_strategy IN ('beforeInteractive','afterInteractive','lazyOnload','worker')),
 priority integer DEFAULT 50 CHECK (priority BETWEEN 0 AND 100), is_active boolean DEFAULT true, notes text,
 created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_site_scripts_active ON site_scripts(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_site_scripts_category ON site_scripts(category);
CREATE TABLE IF NOT EXISTS api_key_config (
 id text PRIMARY KEY, active_slot integer NOT NULL DEFAULT 1 CHECK (active_slot BETWEEN 1 AND 10),
 notes text, updated_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS analytics_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), content_id uuid, content_type text NOT NULL DEFAULT 'news',
 event_type text NOT NULL DEFAULT 'view', user_agent text, referrer text, ip_hash text,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS analytics_content_date ON analytics_events(content_id, created_at DESC);
CREATE INDEX IF NOT EXISTS analytics_created_at ON analytics_events(created_at);
COMMIT;
-- Intentionally no sample rows: migration imports must start with an empty target.
