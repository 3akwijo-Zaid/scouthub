import 'dart:convert';
import 'dart:io';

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
    final (status, body) = answers[key] ?? (200, (recorded['responses'] as Map)[key] ?? (options.method == 'GET' ? null : <String, Object?>{}));
    if (status == null) throw const SocketException('offline');
    if (body == null) return ResponseBody.fromString('{"detail":"Introuvable."}', 404, headers: _json);
    return ResponseBody.fromString(jsonEncode(body), status, headers: _json);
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
  Bench._(this.server, this.api, this.vault, this.session, this.outbox, this.watchlist, this.folder);

  static Future<Bench> create({bool loggedIn = true, Map<String, Object> preferences = const {}}) async {
    SharedPreferences.setMockInitialValues(preferences);
    final stored = await SharedPreferences.getInstance(), server = FakeServer();
    final folder = Directory.systemTemp.createTempSync('scouthub');
    final api = ApiClient(stored, dio: Dio()..httpClientAdapter = server, pocket: Pocket(folder)), vault = MemoryVault(loggedIn ? savedSession : null);
    final session = Session(api, vault);
    await session.restore();
    return Bench._(server, api, vault, session, Outbox(api, stored, () async => folder), Watchlist(api), folder);
  }

  final FakeServer server;
  final ApiClient api;
  final MemoryVault vault;
  final Session session;
  final Outbox outbox;
  final Watchlist watchlist;
  final Directory folder;
  final tilt = StillTilt();
  late final pictures = Pictures(api);
  late final requests = Requests(api);

  Widget app({String start = '/'}) => ScoutHubApp(
    start: start,
    services: (child) => Services(api: api, session: session, outbox: outbox, watchlist: watchlist, requests: requests, pictures: pictures, tilt: tilt, child: child),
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
