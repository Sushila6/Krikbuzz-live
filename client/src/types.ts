export type ExtraType = "wide" | "no_ball" | "bye" | "leg_bye" | null;
export type Bucket = "0-5" | "6-10" | "11+";

export interface User {
  id: number;
  email: string;
  name: string;
  role: "fan" | "admin";
}

export interface Match {
  id: string;
  team_a: string;
  team_b: string;
  status: "live" | "upcoming" | "completed" | string;
  series: string | null;
  venue: string | null;
  format: string;
  scheduled_at: string | null;
  stream_url: string | null;
  result: string | null;
  gender: "men" | "women";
  tournament_id: number | null;
  outcome: "result" | "tie" | "no_result" | null;
  winner: string | null;
}

export type Gender = "men" | "women";

export interface Tournament {
  id: number;
  slug: string;
  name: string;
  gender: Gender;
  format: string;
  kind: "league" | "series" | "world_cup";
  startDate: string | null;
  endDate: string | null;
  location: string | null;
  note: string | null;
  isSample: boolean;
  status: "upcoming" | "live" | "completed";
  teamCount?: number;
  matchCount?: number;
}

export interface TeamInfo {
  id: number;
  name: string;
  shortName: string;
  gender: Gender;
}

export interface Player {
  id: number;
  name: string;
  role: "Batter" | "Bowler" | "All-rounder" | "Wicketkeeper";
  battingStyle: string | null;
  bowlingStyle: string | null;
}

export interface StandingRow {
  team: string;
  played: number;
  won: number;
  lost: number;
  tied: number;
  noResult: number;
  points: number;
  nrr: number;
}

export interface NewsItem {
  id: number;
  title: string;
  summary: string;
  category: string;
  imageUrl: string | null;
  publishedAt: string;
  body?: string;
  sourceName?: string | null; // set when the story comes from another site
  sourceUrl?: string | null;
}

export interface BatterLine {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
}
export interface BowlerLine {
  name: string;
  wickets: number;
  runs: number;
  overs: string;
}
export interface InningsSummary {
  battingTeam: string;
  runs: number;
  wickets: number;
  overs: string;
  topBatters: BatterLine[];
  topBowlers: BowlerLine[];
}
export interface MatchSummaryData {
  matchId: string;
  source: "live" | "sample" | "none";
  innings: InningsSummary[];
}

export interface Ball {
  type: "ball";
  seq: number;
  matchId: string;
  innings: number;
  over: number; // 0-indexed
  ballInOver: number;
  batter: string;
  bowler: string;
  runs: number;
  extras: number;
  totalRuns: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  commentary: string | null;
  commentarySource: "ai" | "template" | null;
}

export interface InningsScore {
  innings: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
}

export interface ChatMessage {
  id: number;
  matchId: string;
  userId: number;
  name: string;
  text: string;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: number;
  name: string;
  points: number;
  scored: number;
  correct: number;
}

export interface Prediction {
  id: number;
  innings: number;
  over: number; // 0-indexed
  bucket: Bucket;
  points: number | null;
  scored: boolean;
}

export interface OverScored {
  innings: number;
  over: number;
  runs: number;
  bucket: Bucket;
}

export interface WeatherData {
  place: string;
  tempC: number;
  humidity: number;
  windKmh: number;
  rainChancePct: number | null;
  summary: string;
  source: string;
}

export interface MatchInfoData {
  toss: { winner: string; decision: "bat" | "bowl" } | null;
  umpires: string[];
  thirdUmpire: string | null;
  referee: string | null;
  pitchReport: string | null;
  superOver: string | null;
  tied: boolean;
  weatherPlace: string | null;
  weather: WeatherData | null;
  isSample: boolean;
}
