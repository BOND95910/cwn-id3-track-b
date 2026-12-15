-- ReceiptRush schema (DESIGN 1.2). Idempotent: safe to run repeatedly.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    username      text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    role          text NOT NULL CHECK (role IN ('staff', 'reviewer', 'admin')),
    unit          text CHECK (unit IN ('U1', 'U2')),
    CONSTRAINT users_staff_unit CHECK ((role = 'staff') = (unit IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS sessions (
    token      text PRIMARY KEY,
    user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id);

CREATE TABLE IF NOT EXISTS batches (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    submitted_by uuid NOT NULL REFERENCES users (id),
    unit         text NOT NULL CHECK (unit IN ('U1', 'U2')),
    urgent       boolean NOT NULL DEFAULT false,
    item_count   integer NOT NULL CHECK (item_count >= 1),
    created_at   timestamptz NOT NULL DEFAULT now()
);

-- enqueue_order: order accepted (global, never reused)
CREATE SEQUENCE IF NOT EXISTS items_enqueue_order_seq;

CREATE TABLE IF NOT EXISTS items (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id        uuid NOT NULL REFERENCES batches (id),
    unit            text NOT NULL CHECK (unit IN ('U1', 'U2')),
    urgent          boolean NOT NULL DEFAULT false,
    enqueue_order   bigint NOT NULL UNIQUE DEFAULT nextval('items_enqueue_order_seq'),
    item_index      integer NOT NULL CHECK (item_index >= 1),
    file_name       text NOT NULL,
    file_path       text NOT NULL,
    mime_type       text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png')),
    size_bytes      integer NOT NULL CHECK (size_bytes >= 1),
    status          text NOT NULL DEFAULT 'QUEUED'
                    CHECK (status IN ('QUEUED', 'PROCESSING', 'OK', 'WARN', 'ALERT', 'INVALID', 'ERROR')),
    -- first final status; written once (trigger below)
    original_status text CHECK (original_status IN ('OK', 'WARN', 'ALERT', 'INVALID', 'ERROR')),
    dispatch_seq    bigint,                       -- first pickup seq, from 1; kept on retry
    attempts        integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3),
    total           bigint,                       -- null when unreadable
    n_items         integer,
    sum_items       bigint,
    conf_pct        integer CHECK (conf_pct BETWEEN 0 AND 100),
    raw             jsonb,                        -- text, logprobs, completion_tokens
    x_upstream      text,
    request_id      text,
    error_message   text,
    created_at      timestamptz NOT NULL DEFAULT now(),
    completed_at    timestamptz,
    -- read-only aliases (names used by the UI / spec)
    seq             bigint GENERATED ALWAYS AS (dispatch_seq) STORED,
    x_request_id    text   GENERATED ALWAYS AS (request_id) STORED,
    -- submission date in Asia/Bangkok (G9)
    submit_date     date   GENERATED ALWAYS AS ((created_at AT TIME ZONE 'Asia/Bangkok')::date) STORED
);
CREATE UNIQUE INDEX IF NOT EXISTS items_dispatch_seq_uk ON items (dispatch_seq) WHERE dispatch_seq IS NOT NULL;
CREATE INDEX IF NOT EXISTS items_pick_idx ON items (urgent, enqueue_order) WHERE status = 'QUEUED';
CREATE INDEX IF NOT EXISTS items_batch_idx ON items (batch_id, item_index);
CREATE INDEX IF NOT EXISTS items_unit_date_idx ON items (unit, submit_date);

-- original_status: write once, never changed afterwards
CREATE OR REPLACE FUNCTION items_original_status_once() RETURNS trigger AS $$
BEGIN
    IF OLD.original_status IS NOT NULL THEN
        NEW.original_status := OLD.original_status;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS items_original_status_once ON items;
CREATE TRIGGER items_original_status_once BEFORE UPDATE ON items
    FOR EACH ROW EXECUTE FUNCTION items_original_status_once();

-- append-only history of reviewer overrides (G8)
CREATE TABLE IF NOT EXISTS item_overrides (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id       uuid NOT NULL REFERENCES items (id),
    prev_status   text NOT NULL,
    new_status    text NOT NULL,
    reason        text NOT NULL,
    overridden_by uuid NOT NULL REFERENCES users (id),
    created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS item_overrides_item_idx ON item_overrides (item_id, created_at);

CREATE OR REPLACE FUNCTION item_overrides_append_only() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'TRUNCATE' THEN RETURN NULL; END IF;
    RAISE EXCEPTION 'item_overrides is append-only';
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS item_overrides_no_change ON item_overrides;
CREATE TRIGGER item_overrides_no_change BEFORE UPDATE OR DELETE ON item_overrides
    FOR EACH ROW EXECUTE FUNCTION item_overrides_append_only();

CREATE TABLE IF NOT EXISTS upstream_stats (
    upstream         text PRIMARY KEY,            -- same value as X-Upstream
    response_count   integer NOT NULL DEFAULT 0,
    last_ok          boolean,
    last_response_at timestamptz,
    updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS system_state (
    key   text PRIMARY KEY,
    value text NOT NULL
);
INSERT INTO system_state (key, value) VALUES
    ('dispatcher_paused', 'false'),
    ('urgent_streak', '0'),
    ('last_dispatch_seq', '0')
ON CONFLICT (key) DO NOTHING;
