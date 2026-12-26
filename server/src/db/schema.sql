CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'fan' CHECK (role IN ('fan','admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  team_a TEXT NOT NULL,
  team_b TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'live',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS balls (
  id BIGSERIAL PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id),
  seq INTEGER NOT NULL,
  innings INTEGER NOT NULL,
  over_no INTEGER NOT NULL,
  ball_in_over INTEGER NOT NULL,
  batter TEXT NOT NULL,
  bowler TEXT NOT NULL,
  runs INTEGER NOT NULL DEFAULT 0,
  extras INTEGER NOT NULL DEFAULT 0,
  extra_type TEXT,
  is_legal BOOLEAN NOT NULL DEFAULT TRUE,
  is_wicket BOOLEAN NOT NULL DEFAULT FALSE,
  commentary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (match_id, seq)
);

CREATE TABLE IF NOT EXISTS predictions (
  id BIGSERIAL PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id),
  user_id BIGINT NOT NULL REFERENCES users(id),
  innings INTEGER NOT NULL,
  over_no INTEGER NOT NULL,
  bucket TEXT NOT NULL CHECK (bucket IN ('0-5','6-10','11+')),
  points INTEGER,
  scored BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (match_id, user_id, innings, over_no)
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id BIGSERIAL PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id),
  user_id BIGINT NOT NULL REFERENCES users(id),
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO matches (id, team_a, team_b, status)
VALUES ('demo', 'India', 'Australia', 'live')
ON CONFLICT (id) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_predictions_unscored ON predictions (match_id) WHERE NOT scored;
CREATE INDEX IF NOT EXISTS idx_predictions_leaderboard ON predictions (match_id, user_id);
CREATE INDEX IF NOT EXISTS idx_balls_match_innings ON balls (match_id, innings, over_no);

CREATE INDEX IF NOT EXISTS idx_chat_match_id ON chat_messages (match_id, id DESC);

ALTER TABLE balls ADD COLUMN IF NOT EXISTS commentary_source TEXT;
CREATE INDEX IF NOT EXISTS idx_balls_no_commentary ON balls (id DESC) WHERE commentary IS NULL;

-- Matches: richer fixture data
ALTER TABLE matches ADD COLUMN IF NOT EXISTS series TEXT;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS venue TEXT;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS format TEXT NOT NULL DEFAULT 'T20';
ALTER TABLE matches ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMPTZ;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS stream_url TEXT;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS result TEXT;
UPDATE matches SET series = 'Krikbuzz Demo Series', venue = 'Demo Ground' WHERE id = 'demo' AND series IS NULL;

-- News
CREATE TABLE IF NOT EXISTS news (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'General',
  image_url TEXT,
  author_id BIGINT REFERENCES users(id),
  published_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_news_published ON news (published_at DESC);

-- Email OTP codes (only a keyed hash of the code is stored)
CREATE TABLE IF NOT EXISTS otp_codes (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  consumed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_otp_email ON otp_codes (email, id DESC);

-- SAMPLE fixtures and results so the home page is not empty (not real matches)
INSERT INTO matches (id, team_a, team_b, status, series, venue, format, scheduled_at, result) VALUES
 ('ind-eng-t20-1', 'India', 'England', 'upcoming', 'Sample T20 Series', 'Mumbai', 'T20', now() + interval '1 day 3 hours', NULL),
 ('aus-nz-odi-1', 'Australia', 'New Zealand', 'upcoming', 'Sample ODI Series', 'Melbourne', 'ODI', now() + interval '2 days', NULL),
 ('sa-pak-t20-2', 'South Africa', 'Pakistan', 'upcoming', 'Sample T20 Series', 'Johannesburg', 'T20', now() + interval '3 days 5 hours', NULL),
 ('sl-ban-test-1', 'Sri Lanka', 'Bangladesh', 'upcoming', 'Sample Test Series', 'Colombo', 'Test', now() + interval '5 days', NULL),
 ('eng-ind-odi-3', 'England', 'India', 'completed', 'Sample ODI Series', 'London', 'ODI', now() - interval '2 days', 'India won by 5 wickets'),
 ('nz-aus-t20-2', 'New Zealand', 'Australia', 'completed', 'Sample T20 Series', 'Auckland', 'T20', now() - interval '4 days', 'Australia won by 12 runs')
ON CONFLICT (id) DO NOTHING;

-- SAMPLE news, only inserted when the table is empty
INSERT INTO news (title, summary, body, category, published_at)
SELECT * FROM (VALUES
 ('The demo match never stops: ball by ball, around the clock',
  'Our simulated India v Australia T20 starts a fresh innings the moment the last one ends, so there is always something to watch.',
  'The demo match is generated by a simulator that bowls a ball every few seconds. Every delivery is stored with a sequence number, so a fan who loses signal can reconnect and replay everything they missed, in order.',
  'Product', now() - interval '1 hour'),
 ('How the over-by-over prediction game is scored',
  'Pick a runs bucket for the next over before it starts. Get it right for 10 points, land one bucket away for 3.',
  'The three buckets are 0 to 5, 6 to 10 and 11 or more. Predictions lock the moment the over begins, and you can make one prediction per over. Scores update on the leaderboard as soon as the over ends.',
  'Predictions', now() - interval '5 hours'),
 ('Explainer: why wides and no-balls are not legal deliveries',
  'They add runs to the total but do not count towards the six balls of an over.',
  'A wide or a no-ball must be bowled again, so the over takes longer than six deliveries. That is why overs are shown like 12.4, meaning twelve completed overs and four legal balls.',
  'Explainer', now() - interval '1 day'),
 ('Lost your signal mid-over? You will not miss a ball',
  'When your connection returns, the app asks for everything after the last ball you saw and fills the gap before going live again.',
  'Each ball carries an increasing sequence number. On reconnect the client sends the last number it has seen, the server replays the rest in order, and then live balls continue with no gaps and no duplicates.',
  'Product', now() - interval '2 days'),
 ('Fan chat etiquette: keep the banter, skip the abuse',
  'Messages are checked before they are posted. Friendly rivalry is welcome, abuse is blocked.',
  'Chat is limited to five messages every ten seconds. A fast word filter and an AI check look at each message, and blocked messages are never shown to other fans.',
  'Community', now() - interval '3 days')
) AS v(title, summary, body, category, published_at)
WHERE NOT EXISTS (SELECT 1 FROM news);

CREATE TABLE IF NOT EXISTS teams (
  id         SERIAL PRIMARY KEY,
  name       TEXT NOT NULL UNIQUE,
  short_name TEXT NOT NULL,
  gender     TEXT NOT NULL CHECK (gender IN ('men', 'women'))
);

CREATE TABLE IF NOT EXISTS players (
  id            SERIAL PRIMARY KEY,
  team_id       INT  NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('Batter', 'Bowler', 'All-rounder', 'Wicketkeeper')),
  batting_style TEXT,
  bowling_style TEXT,
  UNIQUE (team_id, name)
);

CREATE TABLE IF NOT EXISTS tournaments (
  id         SERIAL PRIMARY KEY,
  slug       TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL,
  gender     TEXT NOT NULL CHECK (gender IN ('men', 'women')),
  format     TEXT NOT NULL DEFAULT 'T20',
  kind       TEXT NOT NULL DEFAULT 'league' CHECK (kind IN ('league', 'series', 'world_cup')),
  start_date DATE,
  end_date   DATE,
  location   TEXT,
  note       TEXT,
  is_sample  BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS tournament_teams (
  tournament_id INT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  team_id       INT NOT NULL REFERENCES teams(id)       ON DELETE CASCADE,
  PRIMARY KEY (tournament_id, team_id)
);

ALTER TABLE matches ADD COLUMN IF NOT EXISTS gender TEXT NOT NULL DEFAULT 'men' CHECK (gender IN ('men', 'women'));
ALTER TABLE matches ADD COLUMN IF NOT EXISTS tournament_id INT REFERENCES tournaments(id) ON DELETE SET NULL;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS outcome TEXT CHECK (outcome IN ('result', 'tie', 'no_result'));
ALTER TABLE matches ADD COLUMN IF NOT EXISTS winner  TEXT;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS a_runs  INT;   -- team_a: runs scored
ALTER TABLE matches ADD COLUMN IF NOT EXISTS a_balls INT;   -- team_a: legal balls faced (overs * 6)
ALTER TABLE matches ADD COLUMN IF NOT EXISTS b_runs  INT;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS b_balls INT;
CREATE INDEX IF NOT EXISTS idx_matches_tournament ON matches (tournament_id);

-- ---------------------------------------------------------------------
-- SAMPLE DATA. The dates below are an unofficial sample. Where only a range
-- was known, the individual match dates inside it are placeholders.
-- ---------------------------------------------------------------------

INSERT INTO teams (name, short_name, gender) VALUES
  ('India', 'IND', 'men'), ('Australia', 'AUS', 'men'), ('England', 'ENG', 'men'),
  ('Sri Lanka', 'SL', 'men'), ('Zimbabwe', 'ZIM', 'men'),
  ('Chennai Super Kings', 'CSK', 'men'), ('Mumbai Indians', 'MI', 'men'),
  ('Royal Challengers Bengaluru', 'RCB', 'men'), ('Kolkata Knight Riders', 'KKR', 'men'),
  ('Delhi Capitals', 'DC', 'men'), ('Punjab Kings', 'PBKS', 'men'),
  ('Rajasthan Royals', 'RR', 'men'), ('Sunrisers Hyderabad', 'SRH', 'men'),
  ('Gujarat Titans', 'GT', 'men'), ('Lucknow Super Giants', 'LSG', 'men'),
  ('Mumbai Indians Women', 'MI-W', 'women'), ('Royal Challengers Bengaluru Women', 'RCB-W', 'women'),
  ('Delhi Capitals Women', 'DC-W', 'women'), ('UP Warriorz', 'UPW', 'women'),
  ('Gujarat Giants', 'GG', 'women')
ON CONFLICT (name) DO NOTHING;

INSERT INTO tournaments (slug, name, gender, format, kind, start_date, end_date, location, note) VALUES
  ('demo-cup-2026',   'Krikbuzz Demo Cup 2026', 'men',   'T20',  'league',    '2026-12-08', '2026-12-18', NULL,
     'A made-up tournament with made-up results, used to show how the points table works.'),
  ('ind-sl-t20-2026', 'India v Sri Lanka T20Is', 'men',  'T20',  'series',    '2026-12-24', '2026-12-27', 'Sri Lanka',
     'Two T20Is. Match times and venues are not confirmed.'),
  ('ind-zim-odi-2027','India v Zimbabwe ODIs',   'men',  'ODI',  'series',    '2027-01-03', '2027-01-09', 'Zimbabwe',
     'Number of matches and exact dates inside the range are placeholders.'),
  ('ind-aus-test-2027','India v Australia Tests','men',  'Test', 'series',    '2027-01-21', '2027-03-03', NULL,
     'Number of Tests and exact start dates inside the range are placeholders.'),
  ('wpl-2027',        'WPL 2027',               'women', 'T20',  'league',    '2027-01-14', '2027-02-07', 'Vadodara and Mumbai',
     'Only a few sample fixtures are listed. The full schedule is not loaded.'),
  ('ipl-2027',        'IPL 2027',               'men',   'T20',  'league',    '2027-03-27', '2027-05-30', NULL,
     'Dates are set, but the full match list has not been announced yet.'),
  ('wc-2027',         'ICC Men''s Cricket World Cup 2027', 'men', 'ODI', 'world_cup', '2027-10-02', '2027-11-21', NULL,
     'India''s group games start on 7 October against Australia. The full team list and fixtures are pending.')
ON CONFLICT (slug) DO NOTHING;

-- which teams are in which tournament
INSERT INTO tournament_teams (tournament_id, team_id)
SELECT t.id, tm.id FROM tournaments t JOIN teams tm ON tm.name IN ('India', 'Australia', 'England', 'Sri Lanka') WHERE t.slug = 'demo-cup-2026'
ON CONFLICT DO NOTHING;
INSERT INTO tournament_teams (tournament_id, team_id)
SELECT t.id, tm.id FROM tournaments t JOIN teams tm ON tm.name IN ('India', 'Sri Lanka') WHERE t.slug = 'ind-sl-t20-2026'
ON CONFLICT DO NOTHING;
INSERT INTO tournament_teams (tournament_id, team_id)
SELECT t.id, tm.id FROM tournaments t JOIN teams tm ON tm.name IN ('India', 'Zimbabwe') WHERE t.slug = 'ind-zim-odi-2027'
ON CONFLICT DO NOTHING;
INSERT INTO tournament_teams (tournament_id, team_id)
SELECT t.id, tm.id FROM tournaments t JOIN teams tm ON tm.name IN ('India', 'Australia') WHERE t.slug IN ('ind-aus-test-2027', 'wc-2027')
ON CONFLICT DO NOTHING;
INSERT INTO tournament_teams (tournament_id, team_id)
SELECT t.id, tm.id FROM tournaments t JOIN teams tm ON tm.short_name IN ('MI-W', 'RCB-W', 'DC-W', 'UPW', 'GG') WHERE t.slug = 'wpl-2027'
ON CONFLICT DO NOTHING;
INSERT INTO tournament_teams (tournament_id, team_id)
SELECT t.id, tm.id FROM tournaments t JOIN teams tm ON tm.short_name IN ('CSK', 'MI', 'RCB', 'KKR', 'DC', 'PBKS', 'RR', 'SRH', 'GT', 'LSG') WHERE t.slug = 'ipl-2027'
ON CONFLICT DO NOTHING;

-- fixtures (times are placeholders: 19:00 IST = 13:30 UTC)
INSERT INTO matches (id, team_a, team_b, status, series, venue, format, scheduled_at, gender, tournament_id)
SELECT v.id, v.a, v.b, 'upcoming', t.name, v.venue, t.format, v.at::timestamptz, t.gender, t.id
FROM (VALUES
  ('ind-sl-t20-2026', 'ind-sl-t20-1', 'India', 'Sri Lanka', NULL,        '2026-12-24 13:30+00'),
  ('ind-sl-t20-2026', 'ind-sl-t20-2', 'India', 'Sri Lanka', NULL,        '2026-12-27 13:30+00'),
  ('ind-zim-odi-2027','ind-zim-odi-1','India', 'Zimbabwe',  NULL,        '2027-01-03 08:00+00'),
  ('ind-zim-odi-2027','ind-zim-odi-2','India', 'Zimbabwe',  NULL,        '2027-01-06 08:00+00'),
  ('ind-zim-odi-2027','ind-zim-odi-3','India', 'Zimbabwe',  NULL,        '2027-01-09 08:00+00'),
  ('ind-aus-test-2027','ind-aus-test-1','India','Australia',NULL,        '2027-01-21 04:00+00'),
  ('ind-aus-test-2027','ind-aus-test-2','India','Australia',NULL,        '2027-01-30 04:00+00'),
  ('ind-aus-test-2027','ind-aus-test-3','India','Australia',NULL,        '2027-02-08 04:00+00'),
  ('ind-aus-test-2027','ind-aus-test-4','India','Australia',NULL,        '2027-02-17 04:00+00'),
  ('ind-aus-test-2027','ind-aus-test-5','India','Australia',NULL,        '2027-02-26 04:00+00'),
  ('wpl-2027', 'wpl27-1', 'Mumbai Indians Women', 'Royal Challengers Bengaluru Women', 'Vadodara', '2027-01-14 14:00+00'),
  ('wpl-2027', 'wpl27-2', 'Delhi Capitals Women', 'UP Warriorz',                       'Vadodara', '2027-01-16 14:00+00'),
  ('wpl-2027', 'wpl27-3', 'Gujarat Giants',       'Mumbai Indians Women',              'Vadodara', '2027-01-18 14:00+00'),
  ('wpl-2027', 'wpl27-4', 'Royal Challengers Bengaluru Women', 'Delhi Capitals Women', 'Mumbai',   '2027-01-30 14:00+00'),
  ('wpl-2027', 'wpl27-5', 'UP Warriorz',          'Gujarat Giants',                    'Mumbai',   '2027-02-02 14:00+00'),
  ('wc-2027',  'wc27-ind-aus', 'India', 'Australia', NULL, '2027-10-07 09:00+00')
) AS v(slug, id, a, b, venue, at)
JOIN tournaments t ON t.slug = v.slug
ON CONFLICT (id) DO NOTHING;

-- Demo Cup 2026: made-up, completed results (balls = overs * 6)
INSERT INTO matches (id, team_a, team_b, status, series, format, scheduled_at, gender, tournament_id,
                     outcome, winner, result, a_runs, a_balls, b_runs, b_balls)
SELECT v.id, v.a, v.b, 'completed', t.name, 'T20', v.at::timestamptz, 'men', t.id,
       v.outcome, v.winner, v.result, v.ar, v.ab, v.br, v.bb
FROM (VALUES
  ('dc26-1', 'India',     'Australia', '2026-12-08 13:30+00', 'result',    'India',     'India won by 6 runs',        178, 120, 172, 120),
  ('dc26-2', 'England',   'Sri Lanka', '2026-12-09 13:30+00', 'result',    'Sri Lanka', 'Sri Lanka won by 5 wickets', 151, 120, 152, 106),
  ('dc26-3', 'India',     'England',   '2026-12-11 13:30+00', 'result',    'India',     'India won by 7 wickets',     160, 120, 161,  99),
  ('dc26-4', 'Australia', 'Sri Lanka', '2026-12-13 13:30+00', 'no_result', NULL,        'No result (rain)',          NULL, NULL, NULL, NULL),
  ('dc26-5', 'India',     'Sri Lanka', '2026-12-15 13:30+00', 'result',    'India',     'India won by 7 wickets',     140, 120, 141,  92),
  ('dc26-6', 'Australia', 'England',   '2026-12-18 13:30+00', 'result',    'Australia', 'Australia won by 40 runs',   190, 120, 150, 120)
) AS v(id, a, b, at, outcome, winner, result, ar, ab, br, bb)
JOIN tournaments t ON t.slug = 'demo-cup-2026'
ON CONFLICT (id) DO NOTHING;

-- sample squads (may differ from the official squads)
INSERT INTO players (team_id, name, role, batting_style, bowling_style)
SELECT tm.id, v.name, v.role, v.bat, v.bowl
FROM (VALUES
  ('India', 'Virat Kohli',          'Batter',       'Right-hand bat', 'Right-arm medium'),
  ('India', 'Rohit Sharma',         'Batter',       'Right-hand bat', 'Right-arm off break'),
  ('India', 'Shubman Gill',         'Batter',       'Right-hand bat', NULL),
  ('India', 'Suryakumar Yadav',     'Batter',       'Right-hand bat', 'Right-arm medium'),
  ('India', 'KL Rahul',             'Wicketkeeper', 'Right-hand bat', NULL),
  ('India', 'Rishabh Pant',         'Wicketkeeper', 'Left-hand bat',  NULL),
  ('India', 'Hardik Pandya',        'All-rounder',  'Right-hand bat', 'Right-arm fast-medium'),
  ('India', 'Ravindra Jadeja',      'All-rounder',  'Left-hand bat',  'Left-arm orthodox'),
  ('India', 'Axar Patel',           'All-rounder',  'Left-hand bat',  'Left-arm orthodox'),
  ('India', 'Jasprit Bumrah',       'Bowler',       'Right-hand bat', 'Right-arm fast'),
  ('India', 'Mohammed Siraj',       'Bowler',       'Right-hand bat', 'Right-arm fast'),
  ('India', 'Kuldeep Yadav',        'Bowler',       'Left-hand bat',  'Left-arm wrist spin'),
  ('India', 'Arshdeep Singh',       'Bowler',       'Left-hand bat',  'Left-arm fast-medium'),
  ('Australia', 'Travis Head',      'Batter',       'Left-hand bat',  'Right-arm off break'),
  ('Australia', 'Steve Smith',      'Batter',       'Right-hand bat', 'Right-arm leg break'),
  ('Australia', 'Marnus Labuschagne','Batter',      'Right-hand bat', 'Right-arm leg break'),
  ('Australia', 'Alex Carey',       'Wicketkeeper', 'Left-hand bat',  NULL),
  ('Australia', 'Josh Inglis',      'Wicketkeeper', 'Right-hand bat', NULL),
  ('Australia', 'Glenn Maxwell',    'All-rounder',  'Right-hand bat', 'Right-arm off break'),
  ('Australia', 'Mitchell Marsh',   'All-rounder',  'Right-hand bat', 'Right-arm medium'),
  ('Australia', 'Marcus Stoinis',   'All-rounder',  'Right-hand bat', 'Right-arm medium'),
  ('Australia', 'Pat Cummins',      'Bowler',       'Right-hand bat', 'Right-arm fast'),
  ('Australia', 'Mitchell Starc',   'Bowler',       'Left-hand bat',  'Left-arm fast'),
  ('Australia', 'Josh Hazlewood',   'Bowler',       'Right-hand bat', 'Right-arm fast-medium'),
  ('Australia', 'Adam Zampa',       'Bowler',       'Right-hand bat', 'Right-arm leg break')
) AS v(team, name, role, bat, bowl)
JOIN teams tm ON tm.name = v.team
ON CONFLICT (team_id, name) DO NOTHING;

ALTER TABLE news ADD COLUMN IF NOT EXISTS source_name TEXT;   -- e.g. 'BBC Sport'. NULL for stories written by admins
ALTER TABLE news ADD COLUMN IF NOT EXISTS source_url  TEXT;   -- link to the original story
CREATE UNIQUE INDEX IF NOT EXISTS uq_news_source_url ON news (source_url) WHERE source_url IS NOT NULL;

ALTER TABLE matches ADD COLUMN IF NOT EXISTS scorecard JSONB; -- stored top performers for finished sample matches

-- Sample scorecard (made up) for one finished Demo Cup match
UPDATE matches SET scorecard = '{
  "innings": [
    {"battingTeam": "India", "runs": 178, "wickets": 6, "overs": "20.0",
     "topBatters": [
       {"name": "Virat Kohli", "runs": 62, "balls": 41, "fours": 6, "sixes": 2},
       {"name": "Rohit Sharma", "runs": 48, "balls": 30, "fours": 4, "sixes": 3},
       {"name": "Suryakumar Yadav", "runs": 31, "balls": 14, "fours": 2, "sixes": 2}],
     "topBowlers": [
       {"name": "Mitchell Starc", "wickets": 2, "runs": 34, "overs": "4.0"},
       {"name": "Adam Zampa", "wickets": 2, "runs": 29, "overs": "4.0"},
       {"name": "Pat Cummins", "wickets": 1, "runs": 38, "overs": "4.0"}]},
    {"battingTeam": "Australia", "runs": 172, "wickets": 8, "overs": "20.0",
     "topBatters": [
       {"name": "Travis Head", "runs": 58, "balls": 36, "fours": 6, "sixes": 3},
       {"name": "Glenn Maxwell", "runs": 47, "balls": 24, "fours": 3, "sixes": 3},
       {"name": "Mitchell Marsh", "runs": 29, "balls": 22, "fours": 2, "sixes": 1}],
     "topBowlers": [
       {"name": "Jasprit Bumrah", "wickets": 3, "runs": 24, "overs": "4.0"},
       {"name": "Kuldeep Yadav", "wickets": 2, "runs": 31, "overs": "4.0"},
       {"name": "Arshdeep Singh", "wickets": 2, "runs": 40, "overs": "4.0"}]}
  ]}'::jsonb
WHERE id = 'dc26-1' AND scorecard IS NULL;

ALTER TABLE users ADD COLUMN IF NOT EXISTS security_question    TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS security_answer_hash TEXT;  -- bcrypt hash only, never the answer

ALTER TABLE matches ADD COLUMN IF NOT EXISTS toss_winner    TEXT;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS toss_decision  TEXT;   -- 'bat' or 'bowl'
ALTER TABLE matches ADD COLUMN IF NOT EXISTS umpire1        TEXT;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS umpire2        TEXT;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS third_umpire   TEXT;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS match_referee  TEXT;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS pitch_report   TEXT;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS weather_place  TEXT;   -- city for the live weather (defaults to the venue)
ALTER TABLE matches ADD COLUMN IF NOT EXISTS super_over     TEXT;

-- Faster replay of missed balls (reconnect) and the demo-cleanup job
CREATE INDEX IF NOT EXISTS idx_balls_match_seq ON balls (match_id, seq);
