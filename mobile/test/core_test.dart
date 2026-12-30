import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:scouthub_mobile/core/api_client.dart';
import 'package:scouthub_mobile/core/format.dart';
import 'package:scouthub_mobile/core/models.dart';
import 'package:scouthub_mobile/core/outbox.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'support.dart';

Observation observation({String? photo}) => Observation(
  clientId: Outbox.newId(), playerName: 'Wael Mohya', playerId: id('talent'), seenAt: DateTime(2026, 12, 20), verdict: Verdict.sign,
  ratings: const {'technique': 4, 'vision': 5}, zones: const [(x: 60, y: 40), (x: 70, y: 30)], photoPath: photo,
);

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('the address of the server is completed', () {
    expect(ApiClient.normalise('192.168.1.20'), 'http://192.168.1.20:8080/api');
    expect(ApiClient.normalise(' 192.168.1.20:9000 '), 'http://192.168.1.20:9000/api');
    expect(ApiClient.normalise('https://scouthub.ma/api/'), 'https://scouthub.ma/api');
    expect(() => ApiClient.normalise(''), throwsFormatException);
  });

  test('numbers are written the French way', () {
    expect(money(12500000), '13 M€');
    expect(money(1500000), '1,5 M€');
    expect(money(2000000), '2 M€');
    expect(money(800000), '800 k€');
    expect(thousands(1234567), '1\u202f234\u202f567');
    expect(signed(-14.2), '−14 %');
    expect(initials('Trent Alexander-Arnold'), 'TA');
  });

  test('an observation written without network waits, survives a restart and leaves once', () async {
    final bench = await Bench.create();
    bench.outbox.open('aymen@esi.ac.ma');
    bench.server.offline = true;
    final photo = await bench.outbox.keepPhoto(Uint8List.fromList([0xFF, 0xD8, 0xFF]));

    expect(await bench.outbox.add(observation(photo: photo)), isFalse);
    expect(bench.outbox.waiting, hasLength(1));

    // the app is closed and opened again, somebody else logs in, then its owner comes back
    final again = Outbox(bench.api, await SharedPreferences.getInstance(), () async => bench.folder)..open('autre@club.ma');
    expect(again.waiting, isEmpty);
    bench.server.offline = false;
    again.open('aymen@esi.ac.ma');
    expect(again.waiting.single.zones, hasLength(2));
    await again.flush();
    await Future<void>.delayed(const Duration(milliseconds: 50));

    expect(again.waiting, isEmpty);
    final sent = bench.server.requests.where((r) => r.$1 == 'POST' && r.$2 == '/observations').toList();
    expect(sent, hasLength(1));
    final body = sent.single.$3 as Map;
    expect(body, containsPair('photo', '/9j/'));
    expect(body, containsPair('zones', '60,40;70,30'));
    expect(body, containsPair('technique', 4));
    expect(body.containsKey('photoPath'), isFalse);
    expect(bench.folder.listSync(), isEmpty);
  });

  test('an observation the server refuses is kept with the reason, and does not block the next one', () async {
    final bench = await Bench.create();
    bench.outbox.open('aymen@esi.ac.ma');
    bench.server.answers['POST /observations'] = (400, {'detail': 'La photo est trop lourde.'});
    expect(await bench.outbox.add(observation()), isFalse);
    expect(bench.outbox.waiting.single.error, 'La photo est trop lourde.');

    bench.server.answers['POST /observations'] = (201, <String, Object?>{});
    expect(await bench.outbox.add(observation()), isTrue);
  });

  test('a session is kept, and ends when the server refuses the token', () async {
    final bench = await Bench.create();
    expect(bench.session.user!.name, 'Aymen Benrbib');

    bench.server.answers['GET /watchlist'] = (401, {'detail': 'Jeton refusé.'});
    await expectLater(bench.watchlist.load(), throwsA(isA<ApiError>()));

    expect(bench.session.loggedIn, isFalse);
    expect(bench.session.notice, contains('expiré'));
    await Future<void>.delayed(Duration.zero);
    expect(bench.vault.value, isNull);
  });
}
