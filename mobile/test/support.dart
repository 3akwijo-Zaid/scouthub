import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:scouthub_mobile/app.dart';
import 'package:scouthub_mobile/core/api_client.dart';
import 'package:scouthub_mobile/core/models.dart' show Json;
import 'package:scouthub_mobile/core/outbox.dart';
import 'package:scouthub_mobile/core/pocket.dart';
import 'package:scouthub_mobile/core/session.dart';
import 'package:scouthub_mobile/features/requests/requests.dart';
import 'package:scouthub_mobile/features/watchlist/watchlist.dart';
import 'package:scouthub_mobile/shared/halftone.dart';
import 'package:scouthub_mobile/shared/notifications.dart';
import 'package:scouthub_mobile/shared/services.dart';
import 'package:scouthub_mobile/shared/tilt.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Answers of the real API on the 2026-27 season, recorded once.
final Map<String, dynamic> recorded = jsonDecode(File('test/fixtures/api.json').readAsStringSync()) as Map<String, dynamic>;

int id(String name) => recorded[name] as int;

/// A server in memory: recorded answers, and a list of what the app sent.
class FakeServer implements HttpClientAdapter {
  final requests = <(String method, String path, Object? body)>[];

  /// Answers that replace the recorded ones: (status, body). A null status means no network.
  final answers = <String, (int?, Object?)>{};
  bool offline = false;

  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<Uint8List>? requestStream, Future<void>? cancelFuture) async {
    final path = options.uri.path.replaceFirst('/api', ''), key = '${options.method} $path';
    if (offline) throw const SocketException('offline');
    requests.add((options.method, path, options.data));
    if (path.startsWith('/media/')) return ResponseBody.fromBytes(File('test/fixtures/face.png').readAsBytesSync(), 200);
    final recordedAnswer = !answers.containsKey(key) ? _filterRecorded(key, options.queryParameters) : null;
    final (status, body) = answers[key] ?? (200, recordedAnswer ?? (recorded['responses'] as Map)[key] ?? (options.method == 'GET' ? null : <String, Object?>{}));
    if (status == null) throw const SocketException('offline');
    if (body == null) return ResponseBody.fromString('{"detail":"Introuvable."}', 404, headers: _json);
    return ResponseBody.fromString(jsonEncode(body), status, headers: _json);
  }

  /// The recorded reports list, narrowed by the query parameters the real API honours.
  static Object? _filterRecorded(String key, Map<String, dynamic> query) {
    if (key != 'GET /reports' || !(query.containsKey('playerId') || query.containsKey('q'))) return null;
    final source = (recorded['responses'] as Map)['GET /reports'] as Map?;
    if (source == null) return null;
    var content = [...(source['content'] as List)];
    final playerId = int.tryParse('${query['playerId']}');
    if (playerId != null) content = content.where((r) => (r as Map)['playerId'] == playerId).toList();
    final q = '${query['q'] ?? ''}'.trim().toLowerCase();
    if (q.isNotEmpty) {
      final responses = recorded['responses'] as Map;
      content = content.where((r) {
        final item = r as Map;
        if ('${item['title']}'.toLowerCase().contains(q)) return true;
        final detail = responses['GET /reports/${item['id']}'] as Map?;
        return '${detail?['body'] ?? ''}'.toLowerCase().contains(q);
      }).toList();
    }
    return {...source, 'content': content, 'totalItems': content.length};
  }

  static const _json = {
    Headers.contentTypeHeader: ['application/json'],
  };

  @override
  void close({bool force = false}) {}
}

class MemoryVault implements Vault {
  MemoryVault([this.value]);

  String? value;

  @override
  Future<String?> read() async => value;

  @override
  Future<void> write(String? value) async => this.value = value;
}

/// A phone lying on a table: tests have no accelerometer.
class StillTilt extends Tilt {
  @override
  void start() {}
}

const savedSession = '{"token":"t","expiresAt":"2099-01-01T00:00:00Z","user":{"email":"aymen@esi.ac.ma","fullName":"Aymen Benrbib","role":"SCOUT"}}';

/// Everything main.dart builds, on the fake server.
class Bench {
  Bench._(this.server, this.api, this.vault, this.session, this.outbox, this.watchlist, this.folder, this.preferences);

  static Future<Bench> create({bool loggedIn = true, Map<String, Object> preferences = const {}}) async {
    SharedPreferences.setMockInitialValues(preferences);
    final stored = await SharedPreferences.getInstance(), server = FakeServer();
    final folder = Directory.systemTemp.createTempSync('scouthub');
    final api = ApiClient(stored, dio: Dio()..httpClientAdapter = server, pocket: Pocket(folder)), vault = MemoryVault(loggedIn ? savedSession : null);
    final session = Session(api, vault);
    await session.restore();
    return Bench._(server, api, vault, session, Outbox(api, stored, () async => folder), Watchlist(api), folder, stored);
  }

  final FakeServer server;
  final ApiClient api;
  final MemoryVault vault;
  final Session session;
  final Outbox outbox;
  final Watchlist watchlist;
  final Directory folder;
  final SharedPreferences preferences;
  final tilt = StillTilt();
  late final pictures = Pictures(api);
  late final requests = Requests(api);
  late final notifications = Notifications(preferences);

  Widget app({String start = '/'}) => ScoutHubApp(
    start: start,
    services: (child) => Services(api: api, session: session, outbox: outbox, watchlist: watchlist, requests: requests, pictures: pictures, tilt: tilt, notifications: notifications, child: child),
  );
}

/// The real typeface and icons: without them tests draw boxes and measure text wrong.
Future<void> loadFonts() async {
  Future<ByteData> read(String path) async => ByteData.sublistView(await File(path).readAsBytes());
  await (FontLoader('Archivo')..addFont(read('assets/fonts/Archivo.ttf'))).load();
  await (FontLoader('ArchivoExt')..addFont(read('assets/fonts/ArchivoExt.ttf'))).load();
  final icons = '${Platform.environment['FLUTTER_ROOT']}/bin/cache/artifacts/material_fonts/MaterialIcons-Regular.otf';
  if (File(icons).existsSync()) await (FontLoader('MaterialIcons')..addFont(read(icons))).load();
}

extension Phone on WidgetTester {
  /// A common phone, 390 points wide.
  void usePhone({Size points = const Size(390, 844)}) {
    view
      ..devicePixelRatio = 2
      ..physicalSize = points * 2
      ..padding = const FakeViewPadding(top: 88, bottom: 48);
    addTearDown(view.reset);
  }

  /// The page itself, not the text fields inside it.
  Future<void> scrollTo(Finder target, {double step = 180}) async {
    final size = view.physicalSize / view.devicePixelRatio;
    for (var i = 0; i < 40; i++) {
      if (target.evaluate().isNotEmpty) {
        final at = getCenter(target).dy;
        if (at > 130 && at < size.height - 60) return;
      }
      // from the edge: in the middle, the radar and the pitch keep the finger
      await dragFrom(Offset(6, size.height / 2), Offset(0, -step));
      await pump(const Duration(milliseconds: 300));
    }
    fail('$target never came on the screen');
  }

  /// Springs move by small steps: they need frames, not time.
  Future<void> play([int frames = 240]) async {
    for (var i = 0; i < frames; i++) {
      await pump(const Duration(milliseconds: 16));
    }
  }

  /// Lets the fake network and the image decoder work, then plays the animations. Posters never rest, so no pumpAndSettle.
  Future<void> settle([int rounds = 4]) async {
    for (var i = 0; i < rounds; i++) {
      await runAsync(() => Future<void>.delayed(const Duration(milliseconds: 40)));
      await pump(const Duration(milliseconds: 350));
      await pump(const Duration(milliseconds: 350));
    }
  }
}

/// A recruiter waits for this one.
Map<String, Object?> openRequest() {
  final day = DateTime.now().add(const Duration(days: 3));
  return {
    'id': 1, 'playerId': id('talent'), 'playerName': 'Wael Mohya', 'playerRole': 'Attacking Midfield', 'club': 'Borussia Mönchengladbach', 'matchLabel': 'U19, samedi 15 h',
    'dueOn': day.toIso8601String().substring(0, 10), 'question': 'Son attitude quand il perd le ballon', 'status': 'OPEN', 'requester': 'Rim El Fassi', 'scout': 'Aymen', 'received': true,
  };
}

/// Two dozen centre-forwards of a league.
Map<String, Object?> leaguePlayers() => {
  'totalItems': 24, 'page': 0, 'pageSize': 100,
  'content': [
    for (var i = 0; i < 24; i++)
      {
        'id': 900 + i, 'name': 'Joueur $i', 'position': 'Attack', 'subPosition': 'Centre-Forward', 'league': 'IT1', 'minutes': 900 + i,
        'goalsP90': 0.1 + i * 0.03, 'xgP90': 0.1 + i * 0.025, 'assistsP90': i * 0.01, 'progPassesP90': 1 + i * 0.1, 'progCarriesP90': 1 + i * 0.12, 'dribblesP90': i * 0.08, 'tacklesP90': i * 0.03, 'interceptionsP90': i * 0.01,
      },
  ],
};

/// The recorded answer, where the closest player is a young one nobody knows yet.
Json heir() {
  final answer = jsonDecode(jsonEncode((recorded['responses'] as Map)['GET /twins/players/${id('mbappe')}'])) as Json;
  final twin = ((answer['twins'] as List).first as Json)['player'] as Json;
  twin.addAll({'id': id('talent'), 'name': 'Wael Mohya', 'club': 'Borussia Mönchengladbach', 'age': 18, 'marketValue': 6000000});
  return answer;
}

const _figures = [('goalsP90', 'Buts'), ('assistsP90', 'Passes décisives'), ('xgP90', 'xG'), ('progPassesP90', 'Passes progressives'), ('progCarriesP90', 'Conduites progressives'), ('dribblesP90', 'Dribbles réussis'), ('tacklesP90', 'Tacles gagnés'), ('interceptionsP90', 'Interceptions')];

Json _season(String season, String club, String league, int minutes, List<double> values, List<int> ranks) => {
  'season': season, 'club': club, 'league': league, 'matches': minutes ~/ 85, 'starts': minutes ~/ 90, 'minutes': minutes, 'goals': (values[0] * minutes / 90).round(),
  'assists': (values[1] * minutes / 90).round(), 'shots': minutes ~/ 20, 'tacklesWon': 5, 'interceptions': 4,
  'stats': [for (final (i, (key, label)) in _figures.indexed) {'key': key, 'label': label, 'value': values[i], 'percentile': ranks[i]}],
};

/// Three seasons of a star and one of a young player, as the API gives them once every season is loaded. The figures are made up.
void threeSeasons(Bench bench) {
  bench.server.answers['GET /players/${id('mbappe')}/seasons'] = (200, {
    'statsSeason': '2026-27', 'currentSeason': '2026-27',
    'seasons': [
      _season('2026-27', 'Real Madrid', 'ES1', 1518, [1.01, 0.24, 0.88, 4.9, 5.1, 2.9, 0.18, 0.18], [99, 72, 98, 81, 90, 88, 12, 34]),
      _season('2025-26', 'Real Madrid', 'ES1', 2880, [0.84, 0.19, 0.81, 4.1, 4.4, 2.1, 0.22, 0.09], [94, 55, 95, 66, 84, 70, 18, 11]),
      _season('2024-25', 'Real Madrid', 'ES1', 2907, [0.96, 0.09, 0.8, 4.3, 4.6, 2.6, 0.25, 0.03], [97, 28, 96, 70, 86, 85, 22, 3]),
    ],
  });
  bench.server.answers['GET /players/${id('talent')}/seasons'] = (200, {
    'statsSeason': '2026-27', 'currentSeason': '2026-27',
    'seasons': [_season('2026-27', 'Borussia Mönchengladbach', 'L1', 984, [0.37, 0.18, 0.29, 5.6, 3.8, 1.7, 0.91, 0.55], [91, 66, 82, 74, 88, 90, 48, 41])],
  });
}

/// A squad of twenty for a club, the most used first.
Json clubSquad() {
  const roles = ['Goalkeeper', 'Centre-Back', 'Centre-Back', 'Left-Back', 'Right-Back', 'Defensive Midfield', 'Central Midfield', 'Central Midfield', 'Left Winger', 'Right Winger', 'Centre-Forward', 'Centre-Back', 'Attacking Midfield', 'Centre-Forward', 'Goalkeeper', 'Left-Back', 'Right-Back', 'Defensive Midfield', 'Left Winger', 'Centre-Back'];
  String line(String role) => role == 'Goalkeeper' ? role : role.contains('Back') ? 'Defender' : role.contains('Midfield') ? 'Midfield' : 'Attack';
  return {
    'totalItems': roles.length, 'page': 0, 'pageSize': 100,
    'content': [
      for (final (i, role) in roles.indexed)
        {'id': 700 + i, 'name': 'Prénom Joueur$i', 'position': line(role), 'subPosition': role, 'club': 'Real Madrid', 'clubId': 418, 'league': 'ES1', 'minutes': 1500 - i * 60, 'statsSeason': '2026-27'},
    ],
  };
}

/// A small sky: three groups of forty, and Mbappé among the forwards.
Json galaxy() {
  final chance = Random(7);
  double around(double v, double spread) => v + (chance.nextDouble() + chance.nextDouble() - 1) * spread;
  Json star(int id, String name, String position, String role, int cluster, double x, double y, List<double> v) => {
    'id': id, 'name': name, 'position': position, 'subPosition': role, 'club': 'Club ${id % 20}', 'league': 'ES1', 'age': 24, 'minutes': 1200, 'x': x, 'y': y, 'cluster': cluster,
    for (final (i, key) in ['goalsP90', 'assistsP90', 'xgP90', 'progPassesP90', 'progCarriesP90', 'tacklesP90', 'interceptionsP90', 'dribblesP90'].indexed) key: v[i],
  };
  return {
    'modelVersion': 'test', 'method': 'umap', 'minMinutes': 450, 'features': <String>[], 'noiseCount': 0,
    'clusters': [
      {'id': 0, 'size': 41, 'dominantPosition': 'Attack', 'topFeatures': <String>[]},
      {'id': 1, 'size': 160, 'dominantPosition': 'Midfield', 'topFeatures': <String>[]},
      {'id': 2, 'size': 160, 'dominantPosition': 'Defender', 'topFeatures': <String>[]},
    ],
    'players': [
      star(id('mbappe'), 'Kylian Mbappé', 'Attack', 'Centre-Forward', 0, 9, 2, [1, 0.2, 0.9, 4, 4, 0.2, 0.1, 2.5]),
      for (var i = 0; i < 160; i++) star(3000 + i, 'Jean Avant$i', 'Attack', 'Centre-Forward', 0, around(9, 3), around(2, 3), [around(0.6, 0.2), 0.1, around(0.6, 0.2), 1, 1, 0.3, 0.1, 1]),
      for (var i = 0; i < 160; i++) star(4000 + i, 'Jean Milieu$i', 'Midfield', 'Central Midfield', 1, around(4, 4), around(6, 3), [0.1, 0.2, 0.1, around(6, 1), 2, 1, 0.8, 1]),
      for (var i = 0; i < 160; i++) star(5000 + i, 'Jean Arrière$i', 'Defender', 'Centre-Back', 2, around(1, 3), around(1, 3), [0, 0, 0, 3, 1, around(1.5, 0.3), around(1.4, 0.3), 0.2]),
    ],
  };
}

const league = {
  'league': {'code': 'GB1', 'name': 'Premier League', 'clubs': 12, 'players': 330, 'averageAge': 26.1, 'under23': 70, 'expiringContracts': 31},
  'clubs': [
    {'id': 11, 'name': 'Arsenal', 'players': 27, 'squadValue': 1180000000, 'under23': 1, 'expiringContracts': 0},
    {'id': 405, 'name': 'Aston Villa', 'players': 27, 'squadValue': 560000000, 'under23': 6, 'expiringContracts': 3},
    {'id': 989, 'name': 'Bournemouth', 'players': 27, 'squadValue': 430000000, 'under23': 11, 'expiringContracts': 6},
    {'id': 1148, 'name': 'Brentford', 'players': 27, 'squadValue': 480000000, 'under23': 5, 'expiringContracts': 2},
    {'id': 1237, 'name': 'Brighton', 'players': 27, 'squadValue': 610000000, 'under23': 10, 'expiringContracts': 5},
    {'id': 631, 'name': 'Chelsea', 'players': 27, 'squadValue': 1050000000, 'under23': 4, 'expiringContracts': 1},
    {'id': 873, 'name': 'Crystal Palace', 'players': 27, 'squadValue': 520000000, 'under23': 9, 'expiringContracts': 4},
    {'id': 29, 'name': 'Everton', 'players': 27, 'squadValue': 390000000, 'under23': 3, 'expiringContracts': 0},
    {'id': 931, 'name': 'Fulham', 'players': 27, 'squadValue': 310000000, 'under23': 8, 'expiringContracts': 3},
    {'id': 31, 'name': 'Liverpool', 'players': 27, 'squadValue': 1020000000, 'under23': 2, 'expiringContracts': 6},
    {'id': 281, 'name': 'Manchester City', 'players': 27, 'squadValue': 1240000000, 'under23': 7, 'expiringContracts': 2},
    {'id': 985, 'name': 'Manchester United', 'players': 27, 'squadValue': 820000000, 'under23': 1, 'expiringContracts': 5},
  ],
};

/// The figures of a club: a squad of twenty, from 17 to 36 years old.
Json clubFigures() => {
  'club': {'id': 418, 'name': 'Real Madrid', 'league': 'ES1', 'leagueName': 'LaLiga', 'players': 20, 'averageAge': 26.4, 'squadValue': 980000000, 'valueRank': 1, 'leagueClubs': 20, 'under23': 6, 'expiringContracts': 3},
  'positions': <Json>[], 'ageBands': <Json>[], 'expiringBefore': '2027-12-31',
  'squad': [
    for (var i = 0; i < 20; i++)
      {'id': 700 + i, 'name': 'Prénom Joueur$i', 'position': 'Midfield', 'subPosition': 'Central Midfield', 'clubId': 418, 'club': 'Real Madrid', 'age': 17 + i, if (i % 6 != 5) 'marketValue': (i * 37 % 90 + 3) * 1000000, 'contractExpiration': i < 3 ? '2027-06-30' : '2030-06-30'},
  ],
};

/// Seven people marked Mbappé before me.
void sevenVotes(Bench bench, {Json mine = const {}}) => bench.server.answers['GET /observations/marks'] = (200, {
  'voters': 7, 'others': {'technique': 4.4, 'vision': 4, 'physique': 3.7, 'mental': 4.7, 'speed': 4.6}, 'mine': mine,
});

Json _match(int number, DateTime day, {bool? atHome, List<int>? score, int? minute, List<Json> events = const [], bool mine = false}) => {
  'id': number, 'season': '2026-27', 'league': 'GB1', 'homeClubId': 405, 'home': 'Aston Villa', 'awayClubId': 31, 'away': 'Liverpool FC', 'day': day.toIso8601String().substring(0, 10),
  'homeGoals': ?score?[0], 'awayGoals': ?score?[1], 'atHome': ?atHome, 'minute': ?minute, 'mine': mine, 'events': events,
};

/// Seven matches of a beginner: from one minute to a first goal.
List<Json> storyOf() => [
  for (final (i, minutes) in const [1, 9, 25, 40, 90, 88, 97].indexed)
    {
      'season': i < 2 ? '2025-26' : '2026-27', 'minutes': minutes, 'goals': i == 6 ? 1 : 0, 'assists': 0,
      'match': {..._match(10 + i, DateTime.now().subtract(Duration(days: 50 - 7 * i)), atHome: false, score: [2, 5]), if (i == 0) 'home': 'Tottenham Hotspur'},
    },
];

/// Yesterday a match with a goal of the talent, tomorrow another one, and what the alerts say about it.
void matchDays(Bench bench) {
  final now = DateTime.now(), yesterday = DateTime(now.year, now.month, now.day - 1), tomorrow = DateTime(now.year, now.month, now.day + 1);
  final goal = {'kind': 'GOAL', 'playerId': id('talent'), 'playerName': 'Wael Mohya', 'age': 18, 'clubId': 31, 'minute': 45, 'mine': true};
  Json alert(int number, String kind, int? minute) => {
    'id': number, 'playerId': id('talent'), 'playerName': 'Wael Mohya', 'club': 'Liverpool FC', 'kind': kind, 'createdAt': now.toUtc().toIso8601String(), 'read': false,
    'match': _match(1, yesterday, atHome: false, score: [2, 5], minute: minute),
  };
  bench.server.answers.addAll({
    'GET /alerts': (200, {
      'content': [
        alert(9, 'GOAL', 45), alert(8, 'YELLOW', 60),
        {'id': 7, 'club': 'Liverpool FC', 'kind': 'MATCH', 'createdAt': now.toUtc().toIso8601String(), 'read': true, 'match': _match(2, tomorrow, atHome: false)},
      ],
      'totalItems': 3, 'unread': 2,
    }),
    'GET /matches': (200, [_match(1, yesterday, score: [2, 5], events: [goal], mine: true), _match(2, tomorrow, mine: true)]),
    'GET /matches/first-times': (200, [
      {'kind': 'GOAL', 'playerId': id('talent'), 'playerName': 'Wael Mohya', 'age': 18, 'followed': true, 'minutes': 97, 'match': _match(1, yesterday, atHome: false, score: [2, 5])},
    ]),
    'GET /followed-clubs': (200, [
      {'id': 31, 'name': 'Liverpool FC', 'nextMatch': _match(2, tomorrow, atHome: false)},
    ]),
    'GET /matches/players/${id('talent')}': (200, storyOf()),
  });
}
