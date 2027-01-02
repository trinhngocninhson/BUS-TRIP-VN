// Append-only. Never edit a released migration; add a new one instead.
export const MIGRATIONS: string[] = [
`
CREATE TABLE app_settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE users(id INTEGER PRIMARY KEY, source TEXT NOT NULL, source_uid TEXT NOT NULL, display_name TEXT NOT NULL, reliability TEXT NOT NULL,
  created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL, UNIQUE(source, source_uid));
CREATE TABLE passenger_profiles(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, xp INTEGER NOT NULL DEFAULT 0,
  total_trips INTEGER NOT NULL DEFAULT 0, missions_done INTEGER NOT NULL DEFAULT 0, seed INTEGER NOT NULL);
CREATE TABLE passenger_avatars(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, url TEXT NOT NULL, path TEXT, status TEXT NOT NULL, fetched_at INTEGER);
CREATE TABLE vehicle_tiers(id TEXT PRIMARY KEY, name TEXT NOT NULL, gift_required INTEGER NOT NULL DEFAULT 0, enabled INTEGER NOT NULL DEFAULT 1);
CREATE TABLE vehicle_definitions(id TEXT PRIMARY KEY, name TEXT NOT NULL, tier_id TEXT NOT NULL REFERENCES vehicle_tiers(id), seat_count INTEGER NOT NULL);
CREATE TABLE seats(vehicle_id TEXT NOT NULL REFERENCES vehicle_definitions(id), seat_id TEXT NOT NULL, deck INTEGER NOT NULL, ord INTEGER NOT NULL, PRIMARY KEY(vehicle_id, seat_id));
CREATE TABLE routes(id TEXT PRIMARY KEY, name TEXT NOT NULL, length REAL NOT NULL);
CREATE TABLE route_stops(route_id TEXT NOT NULL REFERENCES routes(id), idx INTEGER NOT NULL, s REAL NOT NULL, name TEXT NOT NULL, world_id TEXT NOT NULL, PRIMARY KEY(route_id, idx));
CREATE TABLE trips(id INTEGER PRIMARY KEY, name TEXT NOT NULL, route_id TEXT NOT NULL REFERENCES routes(id), vehicle_id TEXT NOT NULL REFERENCES vehicle_definitions(id),
  vip_seats INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL, paused INTEGER NOT NULL DEFAULT 0, boarding_open INTEGER NOT NULL DEFAULT 1, emergency INTEGER NOT NULL DEFAULT 0,
  visit_ends_at INTEGER, visit_left INTEGER, stop_index INTEGER NOT NULL DEFAULT 0, checkpoint TEXT, created_at INTEGER NOT NULL, finished_at INTEGER);
CREATE TABLE trip_passengers(id INTEGER PRIMARY KEY, trip_id INTEGER NOT NULL REFERENCES trips(id), user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seat_id TEXT NOT NULL, tier TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN('Occupied','Left')), joined_at INTEGER NOT NULL);
CREATE UNIQUE INDEX ux_trip_seat ON trip_passengers(trip_id, seat_id) WHERE status='Occupied';
CREATE UNIQUE INDEX ux_trip_user ON trip_passengers(trip_id, user_id) WHERE status='Occupied';
CREATE TABLE waitlist_entries(id INTEGER PRIMARY KEY, trip_id INTEGER NOT NULL REFERENCES trips(id), user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, tier TEXT NOT NULL, created_at INTEGER NOT NULL, UNIQUE(trip_id, user_id));
CREATE TABLE gift_rules(id INTEGER PRIMARY KEY, name TEXT NOT NULL, gift TEXT NOT NULL, min_count INTEGER NOT NULL, tier TEXT NOT NULL, quota INTEGER, valid_until INTEGER, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE gift_events(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, gift TEXT NOT NULL, count INTEGER NOT NULL, source TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE boarding_tokens(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, trip_id INTEGER NOT NULL REFERENCES trips(id), rule_id INTEGER NOT NULL REFERENCES gift_rules(id),
  gift_event_id TEXT NOT NULL UNIQUE REFERENCES gift_events(id) ON DELETE CASCADE, tier TEXT NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE comments(id INTEGER PRIMARY KEY, event_id TEXT UNIQUE NOT NULL, trip_id INTEGER, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE, text TEXT NOT NULL, source TEXT NOT NULL, command TEXT, result TEXT, created_at INTEGER NOT NULL);
CREATE INDEX ix_comments_time ON comments(created_at);
CREATE TABLE processed_events(event_id TEXT PRIMARY KEY, kind TEXT NOT NULL, source TEXT NOT NULL, status TEXT NOT NULL, error TEXT, created_at INTEGER NOT NULL);
CREATE INDEX ix_processed_time ON processed_events(created_at);
CREATE TABLE mission_progress(trip_id INTEGER NOT NULL REFERENCES trips(id), mission_id TEXT NOT NULL, progress INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'active', done_at INTEGER, PRIMARY KEY(trip_id, mission_id));
CREATE TABLE mission_audit(id INTEGER PRIMARY KEY, trip_id INTEGER NOT NULL, mission_id TEXT NOT NULL, key TEXT NOT NULL, created_at INTEGER NOT NULL, UNIQUE(trip_id, mission_id, key));
CREATE TABLE events(id INTEGER PRIMARY KEY, trip_id INTEGER NOT NULL REFERENCES trips(id), template TEXT NOT NULL, data TEXT NOT NULL, status TEXT NOT NULL, starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL);
CREATE TABLE event_participants(event_id INTEGER NOT NULL REFERENCES events(id), user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, result TEXT, PRIMARY KEY(event_id, user_id));
CREATE TABLE vote_sessions(id INTEGER PRIMARY KEY, trip_id INTEGER NOT NULL REFERENCES trips(id), title TEXT NOT NULL, status TEXT NOT NULL, ends_at INTEGER NOT NULL);
CREATE TABLE vote_options(vote_id INTEGER NOT NULL REFERENCES vote_sessions(id), code TEXT NOT NULL, destination_id TEXT NOT NULL, name TEXT NOT NULL, PRIMARY KEY(vote_id, code));
CREATE TABLE votes(vote_id INTEGER NOT NULL REFERENCES vote_sessions(id), user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, code TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(vote_id, user_id));
CREATE TABLE referrals(code TEXT PRIMARY KEY, inviter_id INTEGER REFERENCES users(id) ON DELETE CASCADE, trip_id INTEGER NOT NULL REFERENCES trips(id), max_uses INTEGER NOT NULL, expires_at INTEGER NOT NULL, copies INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE referral_conversions(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, code TEXT NOT NULL REFERENCES referrals(code) ON DELETE CASCADE, reliability TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE achievements(id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL);
CREATE TABLE passenger_achievements(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, achievement_id TEXT NOT NULL REFERENCES achievements(id), earned_at INTEGER NOT NULL, PRIMARY KEY(user_id, achievement_id));
CREATE TABLE passenger_checkins(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, trip_id INTEGER NOT NULL REFERENCES trips(id), world_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(user_id, trip_id, world_id));
CREATE TABLE photos(id INTEGER PRIMARY KEY, trip_id INTEGER NOT NULL REFERENCES trips(id), path TEXT NOT NULL, template TEXT NOT NULL, ratio TEXT NOT NULL, location TEXT NOT NULL, user_id INTEGER REFERENCES users(id) ON DELETE SET NULL, created_at INTEGER NOT NULL);
CREATE TABLE system_logs(id INTEGER PRIMARY KEY, level TEXT NOT NULL, area TEXT NOT NULL, message TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE admin_audit_logs(id INTEGER PRIMARY KEY, command TEXT NOT NULL, args TEXT NOT NULL, ok INTEGER NOT NULL, error TEXT, created_at INTEGER NOT NULL);
CREATE TABLE connector_health(id INTEGER PRIMARY KEY, adapter TEXT NOT NULL, state TEXT NOT NULL, detail TEXT NOT NULL, created_at INTEGER NOT NULL);
`,
`
ALTER TABLE passenger_profiles ADD COLUMN gender TEXT;
ALTER TABLE passenger_profiles ADD COLUMN age_group TEXT;
ALTER TABLE passenger_profiles ADD COLUMN persona_source TEXT;
`,
`
ALTER TABLE trips ADD COLUMN destination_id TEXT NOT NULL DEFAULT 'thach_long';
`,
];
