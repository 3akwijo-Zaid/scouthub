/// Mirrors of the API bodies the app reads (docs/api/openapi.yaml). Unknown values are null.
typedef Json = Map<String, dynamic>;

double? _d(Object? v) => (v as num?)?.toDouble();
int? _i(Object? v) => (v as num?)?.toInt();

class User {
  const User({required this.email, required this.role, this.fullName});

  factory User.fromJson(Json j) => User(email: j['email'] as String, role: j['role'] as String, fullName: j['fullName'] as String?);

  final String email;
  final String role;
  final String? fullName;

  String get name => (fullName ?? '').trim().isEmpty ? email.split('@').first : fullName!.trim();

  Json toJson() => {'email': email, 'role': role, 'fullName': fullName};
}

class Player {
  const Player({
    required this.id, required this.name, this.position, this.subPosition, this.club, this.clubId, this.league,
    this.nationality, this.age, this.marketValue, this.minutes, this.foot, this.heightCm, this.fairValue, this.contract, this.shirt, this.estimate,
  });

  factory Player.fromJson(Json j) => Player(
    id: _i(j['id'])!, name: j['name'] as String, position: j['position'] as String?, subPosition: j['subPosition'] as String?,
    club: j['club'] as String?, clubId: _i(j['clubId']), league: j['league'] as String?, nationality: j['nationality'] as String?,
    age: _i(j['age']), marketValue: _i(j['marketValue']), minutes: _i(j['minutes']), foot: j['foot'] as String?, heightCm: _i(j['heightCm']),
    fairValue: _i(j['fairValue']), contract: DateTime.tryParse(j['contractExpiration'] as String? ?? ''), shirt: _i(j['shirtNumber']), estimate: _i(j['estimatedValue']),
  );

  final int id;
  final String name;
  final String? position, subPosition, club, league, nationality, foot;
  final int? clubId, age, marketValue, minutes, heightCm, shirt;

  /// What FotMob says he is worth: another measure, shown when we have no market value.
  final int? estimate;

  /// What our model thinks he is worth, often wrong by a third: shown as a range, from half to double.
  final int? fairValue;
  final DateTime? contract;

  String? get role => subPosition ?? position;
}

/// A bar of a profile: his value, and his rank among the players of his role.
class Metric {
  const Metric({required this.key, required this.label, this.value, this.percentile});

  factory Metric.fromJson(Json j) =>
      Metric(key: j['key'] as String, label: j['label'] as String, value: _d(j['value'] ?? j['total']), percentile: _d(j['percentile']));

  final String key, label;
  final double? value, percentile;
}

/// One statistic of two players, per 90 minutes, and what the difference costs to their score.
/// [minePct] and [hisPct] are their percentiles among the players of the target's role (0 to 100).
typedef Gap = ({String key, String label, double mine, double his, double lost, double? minePct, double? hisPct});

class Twin {
  const Twin({required this.player, required this.score, required this.gaps});

  factory Twin.fromJson(Json j) => Twin(
    player: Player.fromJson(j['player'] as Json),
    score: _d(j['score'])!,
    gaps: [
      for (final g in j['breakdown'] as List)
        (
          key: (g as Json)['key'] as String,
          label: g['label'] as String,
          mine: _d(g['targetValue'])!,
          his: _d(g['twinValue'])!,
          lost: _d(g['lost'])!,
          minePct: _d(g['targetPercentile']),
          hisPct: _d(g['twinPercentile']),
        ),
    ],
  );

  final Player player;
  final double score;

  /// The two players on each statistic, per 90 minutes, and what the gap costs.
  final List<Gap> gaps;
}

class TwinResult {
  const TwinResult({required this.target, required this.profile, required this.strengths, required this.peers, this.twins = const [], this.candidates = 0, this.poolSize = 0, this.setAside = 0});

  factory TwinResult.fromJson(Json j) => TwinResult(
    target: Player.fromJson(j['target'] as Json),
    profile: [for (final m in j['targetProfile'] as List) Metric.fromJson(m as Json)],
    strengths: [for (final s in j['strengths'] as List? ?? const []) s as String],
    peers: j['peers'] as String? ?? '',
    twins: [for (final t in j['twins'] as List? ?? const []) Twin.fromJson(t as Json)],
    candidates: _i(j['candidates']) ?? 0,
    poolSize: _i(j['poolSize']) ?? 0,
    setAside: _i(j['setAside']) ?? 0,
  );

  final Player target;
  final List<Metric> profile;
  final List<String> strengths;
  final String peers;
  final int candidates;
  final int poolSize;
  final int setAside;

  /// Everyone who passes the filters, best first.
  final List<Twin> twins;

  /// The closest one, or null when nobody plays like him.
  Twin? get twin => twins.firstOrNull;
}

class Talent {
  const Talent({
    required this.player, required this.age, required this.minutes, required this.goals, required this.assists, required this.starts,
    required this.score, required this.playingShare, required this.figures, required this.strengths, this.production, this.model,
  });

  factory Talent.fromJson(Json j) {
    final like = j['playsLike'] as Json?;
    return Talent(
      player: Player.fromJson(j), age: _i(j['age'])!, minutes: _i(j['minutes'])!, goals: _i(j['goals'])!, assists: _i(j['assists'])!,
      starts: _i(j['starts'])!, score: _d(j['score'])!, playingShare: _d(j['playingShare'])!, production: _d(j['production']),
      figures: [for (final f in j['figures'] as List) Metric.fromJson(f as Json)],
      strengths: [for (final s in j['strengths'] as List) s as String],
      model: like == null ? null : (id: _i(like['id'])!, name: like['name'] as String),
    );
  }

  final Player player;
  final int age, minutes, goals, assists, starts;
  final double score, playingShare;
  final double? production;
  final List<Metric> figures;
  final List<String> strengths;

  /// The established player whose season looks the most like his.
  final ({int id, String name})? model;
}

/// What a player did in one season. [stats]: per 90 minutes, with his rank among the players of his role that season.
class SeasonLine {
  const SeasonLine({
    required this.season, required this.minutes, this.club, this.league, this.matches, this.starts, this.goals, this.assists, this.shots, this.tacklesWon,
    this.interceptions, this.xg, this.stats = const [],
  });

  factory SeasonLine.fromJson(Json j) => SeasonLine(
    season: j['season'] as String, minutes: _i(j['minutes'])!, club: j['club'] as String?, league: j['league'] as String?, matches: _i(j['matches']),
    starts: _i(j['starts']), goals: _i(j['goals']), assists: _i(j['assists']), shots: _i(j['shots']), tacklesWon: _i(j['tacklesWon']),
    interceptions: _i(j['interceptions']), xg: _d(j['xg']), stats: [for (final m in j['stats'] as List? ?? const []) Metric.fromJson(m as Json)],
  );

  final String season;
  final String? club, league;
  final int minutes;
  final int? matches, starts, goals, assists, shots, tacklesWon, interceptions;
  final double? xg;
  final List<Metric> stats;

  /// 2026–27
  String get label => season.replaceFirst('-', '–');

  /// Enough minutes to be placed among the others.
  bool get ranked => stats.any((m) => m.percentile != null);

  Metric? stat(String key) => stats.where((m) => m.key == key).firstOrNull;
}

/// A player on the map of the styles of play: two neighbours do the same things on the pitch.
class Star {
  const Star({required this.player, required this.x, required this.y, required this.zone, required this.figures});

  factory Star.fromJson(Json j) => Star(
    player: Player.fromJson(j), x: _d(j['x'])!, y: _d(j['y'])!, zone: _i(j['cluster'])!,
    figures: [for (final key in figureKeys) _d(j[key])],
  );

  static const figureKeys = ['goalsP90', 'assistsP90', 'xgP90', 'progPassesP90', 'progCarriesP90', 'tacklesP90', 'interceptionsP90', 'dribblesP90'];

  final Player player;
  final double x, y;

  /// Group of the map, -1 for a player unlike the others.
  final int zone;

  /// In the order of [figureKeys]; null when the player has no figure for it.
  final List<double?> figures;
}

class WatchItem {
  const WatchItem({
    required this.playerId, required this.name, this.position, this.club, this.age, this.marketValue, this.valueChangePct,
    this.status = Stage.watch, this.priority = Priority.medium, this.note,
  });

  factory WatchItem.fromJson(Json j) => WatchItem(
    playerId: _i(j['playerId'])!, name: j['name'] as String, position: j['position'] as String?, club: j['club'] as String?,
    age: _i(j['age']), marketValue: _i(j['marketValue']), valueChangePct: _d(j['valueChangePct']),
    status: Stage.of(j['status'] as String?), priority: Priority.of(j['priority'] as String?), note: j['note'] as String?,
  );

  final int playerId;
  final String name;
  final String? position, club;
  final int? age, marketValue;
  final double? valueChangePct;
  final Stage status;
  final Priority priority;
  final String? note;

  WatchItem changed({Stage? status, Priority? priority, String? note}) => WatchItem(
    playerId: playerId, name: name, position: position, club: club, age: age, marketValue: marketValue, valueChangePct: valueChangePct,
    status: status ?? this.status, priority: priority ?? this.priority, note: note == null ? this.note : (note.trim().isEmpty ? null : note.trim()),
  );
}

/// How far the club is with a followed player: the same steps as the shortlist of the web app.
enum Stage {
  watch('TO_WATCH', 'À surveiller'),
  contacted('CONTACTED', 'Contacté'),
  talks('NEGOTIATING', 'En négociation'),
  signed('SIGNED', 'Signé'),
  dropped('DISMISSED', 'Écarté');

  const Stage(this.code, this.label);

  final String code, label;

  static Stage of(String? code) => values.firstWhere((s) => s.code == code, orElse: () => watch);

  /// One step forward: from "écarté", back to the start. Null at the end.
  Stage? get next => switch (this) { watch => contacted, contacted => talks, talks => signed, signed => null, dropped => watch };
}

enum Priority {
  high('HIGH', 'Haute'),
  medium('MEDIUM', 'Moyenne'),
  low('LOW', 'Basse');

  const Priority(this.code, this.label);

  final String code, label;

  static Priority of(String? code) => values.firstWhere((p) => p.code == code, orElse: () => medium);
}

/// Score and clock while a match is being played.
class MatchLive {
  const MatchLive({required this.state, this.displayClock, this.clock, this.homeGoals, this.awayGoals});

  factory MatchLive.fromJson(Json j) => MatchLive(
    state: j['state'] as String? ?? '', displayClock: j['displayClock'] as String?, clock: _i(j['clock']),
    homeGoals: _i(j['homeGoals']), awayGoals: _i(j['awayGoals']),
  );

  final String state;
  final String? displayClock;
  final int? clock, homeGoals, awayGoals;
}

/// A match, as the alerts and the calendar give it. Without a kick-off, the league has not set the time yet.
class MatchInfo {
  const MatchInfo({
    required this.id, required this.homeId, required this.home, required this.awayId, required this.away, required this.day,
    this.homeGoals, this.awayGoals, this.kickoff, this.atHome = true, this.minute, this.league, this.matchday, this.mine = false, this.events = const [], this.live,
  });

  factory MatchInfo.fromJson(Json j) => MatchInfo(
    id: _i(j['id'])!, homeId: _i(j['homeClubId'])!, home: j['home'] as String, awayId: _i(j['awayClubId'])!, away: j['away'] as String,
    day: DateTime.parse(j['day'] as String), homeGoals: _i(j['homeGoals']), awayGoals: _i(j['awayGoals']), kickoff: DateTime.tryParse(j['kickoff'] as String? ?? '')?.toLocal(),
    atHome: j['atHome'] as bool? ?? true, minute: _i(j['minute']), league: j['league'] as String?, matchday: _i(j['matchday']), mine: j['mine'] as bool? ?? false,
    events: [for (final e in j['events'] as List? ?? const []) MatchEvent.fromJson(e as Json)],
    live: j['live'] == null ? null : MatchLive.fromJson(j['live'] as Json),
  );

  final int id, homeId, awayId;
  final String home, away;
  final DateTime day;
  final int? homeGoals, awayGoals;
  final DateTime? kickoff;

  /// For the news of a player or a team: is it the home side? And the minute of the goal or the card.
  final bool atHome;
  final int? minute;
  final String? league;
  final int? matchday;

  /// A team or a player the reader follows is in it.
  final bool mine;
  final List<MatchEvent> events;
  final MatchLive? live;

  bool get played => homeGoals != null && awayGoals != null;
  bool get liveNow => live?.state == 'in';
  String get opponent => atHome ? away : home;
}

/// Who scored, or was booked.
class MatchEvent {
  const MatchEvent({required this.kind, required this.playerId, required this.name, required this.clubId, required this.minute, this.age, this.mine = false});

  factory MatchEvent.fromJson(Json j) => MatchEvent(
    kind: j['kind'] as String, playerId: _i(j['playerId'])!, name: j['playerName'] as String, clubId: _i(j['clubId'])!, minute: _i(j['minute'])!, age: _i(j['age']),
    mine: j['mine'] as bool? ?? false,
  );

  final String kind, name;
  final int playerId, clubId, minute;
  final int? age;
  final bool mine;
}

/// What a player did in one match.
class PlayerMatch {
  const PlayerMatch({required this.season, required this.match, required this.minutes, required this.goals, required this.assists});

  factory PlayerMatch.fromJson(Json j) => PlayerMatch(
    season: j['season'] as String, match: MatchInfo.fromJson(j['match'] as Json), minutes: _i(j['minutes'])!, goals: _i(j['goals']) ?? 0, assists: _i(j['assists']) ?? 0,
  );

  final String season;
  final MatchInfo match;
  final int minutes, goals, assists;
}

/// A young player who has just played, finished or scored in a first match.
class FirstTime {
  const FirstTime({required this.kind, required this.playerId, required this.name, required this.minutes, required this.match, this.age});

  factory FirstTime.fromJson(Json j) => FirstTime(
    kind: j['kind'] as String, playerId: _i(j['playerId'])!, name: j['playerName'] as String, minutes: _i(j['minutes'])!, match: MatchInfo.fromJson(j['match'] as Json), age: _i(j['age']),
  );

  final String kind, name;
  final int playerId, minutes;
  final MatchInfo match;
  final int? age;
}

class AlertItem {
  const AlertItem({
    required this.id, required this.kind, required this.createdAt, required this.read, this.playerId, this.playerName, this.club, this.changePct, this.match,
  });

  factory AlertItem.fromJson(Json j) => AlertItem(
    id: _i(j['id'])!, playerId: _i(j['playerId']), playerName: j['playerName'] as String?, club: j['club'] as String?, kind: j['kind'] as String,
    createdAt: DateTime.parse(j['createdAt'] as String), read: j['read'] as bool, changePct: _d(j['changePct']),
    match: j['match'] == null ? null : MatchInfo.fromJson(j['match'] as Json),
  );

  final int id;

  /// Absent for the news of a team: [club] names it.
  final int? playerId;
  final String? playerName, club;
  final String kind;
  final DateTime createdAt;
  final bool read;
  final double? changePct;
  final MatchInfo? match;

  /// A goal or a card: shown full screen.
  bool get moment => playerId != null && match?.minute != null && const {'GOAL', 'YELLOW', 'RED'}.contains(kind);

  AlertItem asRead() => AlertItem(id: id, playerId: playerId, playerName: playerName, club: club, kind: kind, createdAt: createdAt, read: true, changePct: changePct, match: match);
}

enum Verdict {
  sign('SIGN', 'À recruter'),
  follow('FOLLOW', 'À revoir'),
  pass('PASS', 'Non retenu');

  const Verdict(this.code, this.label);

  final String code, label;

  static Verdict of(String code) => values.firstWhere((v) => v.code == code);
}

/// The five things a scout marks from 1 to 5, in the order of the radar.
const marks = [
  (key: 'technique', label: 'Technique'),
  (key: 'vision', label: 'Vision'),
  (key: 'physique', label: 'Physique'),
  (key: 'mental', label: 'Mental'),
  (key: 'speed', label: 'Vitesse'),
];

/// What a scout saw at the ground. The same shape waits in the phone and comes back from the API.
/// The five marks of a player: the average of the others, one vote per person, next to mine.
class PlayerMarks {
  const PlayerMarks({this.voters = 0, this.others = const {}, this.mine = const {}});

  factory PlayerMarks.fromJson(Json j) {
    Map<String, double> side(Object? v) => {for (final e in (v as Map? ?? const {}).entries) e.key as String: _d(e.value)!};
    return PlayerMarks(voters: _i(j['voters']) ?? 0, others: side(j['others']), mine: side(j['mine']));
  }

  /// People who marked him, without me.
  final int voters;
  final Map<String, double> others, mine;
}

/// Where I am furthest from the others, in words. Null while there is nothing to compare.
String? apart(Map<String, num> mine, PlayerMarks all) {
  final gaps = [
    for (final m in marks)
      if (mine[m.key] != null && all.others[m.key] != null) (label: m.label.toLowerCase(), mine: mine[m.key]!.toDouble(), others: all.others[m.key]!),
  ]..sort((a, b) => (b.mine - b.others).abs().compareTo((a.mine - a.others).abs()));
  if (gaps.isEmpty) return null;
  String n(double v) => v.toStringAsFixed(v == v.roundToDouble() ? 0 : 1).replaceAll('.', ',');
  final most = gaps.first, gap = most.mine - most.others, them = all.voters == 1 ? 'que l’autre avis' : 'que les ${all.voters} autres';
  if (gap.abs() < 0.8) return 'Vous le voyez comme les autres.';
  return 'Vous êtes plus ${gap > 0 ? 'généreux' : 'sévère'} $them pour ${const {'vitesse': 'la', 'vision': 'la', 'technique': 'la'}[most.label] ?? 'le'} ${most.label} : ${n(most.mine)} contre ${n(most.others)}.';
}

class Observation {
  const Observation({
    required this.clientId, required this.playerName, required this.seenAt, required this.verdict, required this.ratings,
    this.id, this.playerId, this.matchLabel, this.note, this.zones = const [], this.place, this.latitude, this.longitude,
    this.photoPath, this.hasPhoto = false, this.author, this.error,
  });

  factory Observation.fromJson(Json j) => Observation(
    clientId: j['clientId'] as String, id: _i(j['id']), playerId: _i(j['playerId']), playerName: j['playerName'] as String,
    matchLabel: j['matchLabel'] as String?, seenAt: DateTime.parse(j['seenAt'] as String), verdict: Verdict.of(j['verdict'] as String),
    ratings: {for (final m in marks) if (j[m.key] != null) m.key: _i(j[m.key])!}, note: j['note'] as String?,
    zones: [
      for (final z in (j['zones'] as String? ?? '').split(';'))
        if (z.isNotEmpty) (x: int.parse(z.split(',')[0]), y: int.parse(z.split(',')[1])),
    ],
    place: j['place'] as String?, latitude: _d(j['latitude']), longitude: _d(j['longitude']), hasPhoto: j['hasPhoto'] as bool? ?? false,
    author: j['author'] as String?, photoPath: j['photoPath'] as String?, error: j['error'] as String?,
  );

  /// Chosen by the phone, so that an observation sent twice is stored once.
  final String clientId;

  /// Null until the server has it.
  final int? id;
  final int? playerId;
  final String playerName;
  final String? matchLabel, note, place, author;
  final DateTime seenAt;
  final Verdict verdict;
  final Map<String, int> ratings;

  /// In % of the pitch, attacking to the right.
  final List<({int x, int y})> zones;
  final double? latitude, longitude;
  final String? photoPath;
  final bool hasPhoto;

  /// Why the server refused it. It stays in the phone, never lost.
  final String? error;

  double? get average => ratings.isEmpty ? null : ratings.values.reduce((a, b) => a + b) / ratings.length;

  Observation refused(String? why) => Observation(
    clientId: clientId, playerId: playerId, playerName: playerName, matchLabel: matchLabel, seenAt: seenAt, verdict: verdict, ratings: ratings,
    note: note, zones: zones, place: place, latitude: latitude, longitude: longitude, photoPath: photoPath, error: why,
  );

  /// Body of POST /observations.
  Json toRequest({String? photo}) => {
    'clientId': clientId, 'playerId': ?playerId, 'playerName': playerName, 'matchLabel': ?matchLabel,
    'seenAt': seenAt.toUtc().toIso8601String(), 'verdict': verdict.code, ...ratings, 'note': ?note,
    if (zones.isNotEmpty) 'zones': zones.map((z) => '${z.x},${z.y}').join(';'),
    'place': ?place, 'latitude': ?latitude, 'longitude': ?longitude, 'photo': ?photo,
  };

  Json toStorage() => {...toRequest(), 'photoPath': ?photoPath, 'error': ?error};
}

/// A recruiter asks a scout to go and see a player. The scout's next observation of this player answers it.
class ObservationRequest {
  const ObservationRequest({
    required this.id, required this.playerId, required this.playerName, required this.requester, required this.scout, required this.open, required this.received,
    this.playerRole, this.club, this.matchLabel, this.dueOn, this.question,
  });

  factory ObservationRequest.fromJson(Json j) => ObservationRequest(
    id: _i(j['id'])!, playerId: _i(j['playerId'])!, playerName: j['playerName'] as String, requester: j['requester'] as String, scout: j['scout'] as String,
    open: j['status'] == 'OPEN', received: j['received'] as bool, playerRole: j['playerRole'] as String?, club: j['club'] as String?,
    matchLabel: j['matchLabel'] as String?, dueOn: j['dueOn'] == null ? null : DateTime.parse(j['dueOn'] as String), question: j['question'] as String?,
  );

  final int id, playerId;
  final String playerName, requester, scout;
  final String? playerRole, club, matchLabel, question;

  /// A day, without a time.
  final DateTime? dueOn;
  final bool open;

  /// The reader is the scout.
  final bool received;

  /// Whole days left, 0 today, negative when it is late.
  int? get daysLeft {
    final due = dueOn, now = DateTime.now();
    return due == null ? null : DateTime.utc(due.year, due.month, due.day).difference(DateTime.utc(now.year, now.month, now.day)).inDays;
  }

  Player get player => Player(id: playerId, name: playerName, subPosition: playerRole, club: club);
}
